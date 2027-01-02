// POST /api/razorpay-webhook
// Safety net: marks the payment Paid even if the customer closed the browser right after paying.
// Razorpay Dashboard -> Account & Settings -> Webhooks -> add URL, events: payment.captured, order.paid,
// payment_link.paid (WhatsApp payment links), and set a webhook secret (=> RAZORPAY_WEBHOOK_SECRET).
import { adminClient, env, handler, readRawBody, send, HttpError, verifyWebhookSignature, settleOrder, settlePaymentLink, razorpay } from './_lib/core.js';
import { settleShipmentOrder } from './_lib/shipping.js';
import { verifyWorkerSignature, readBankMail, parseHdfcCredit, recordCredit } from './_lib/upi.js';

// We need the untouched raw body to check the signature.
export const config = { api: { bodyParser: false } };

const MAIL_MAX = 512 * 1024;
async function readBuffer(req) {
  const chunks = []; let n = 0;
  for await (const c of req) { const b = typeof c === 'string' ? Buffer.from(c) : c; n += b.length; if (n > MAIL_MAX) throw new HttpError(413, 'Too big'); chunks.push(b); }
  return Buffer.concat(chunks);
}

// POST /api/upi-mail (vercel.json rewrite to ?mail=1): an HDFC credit e-mail from our Cloudflare worker.
async function upiMail(req, res) {
  const raw = await readBuffer(req);
  if (!verifyWorkerSignature(req.headers, raw)) throw new HttpError(401, 'Not signed');
  const { text } = await readBankMail(raw);
  const credit = parseHdfcCredit(text);
  if (!credit) return send(res, 200, { ignored: 'not a UPI credit' });
  const r = await recordCredit(adminClient(), credit);
  console.log('[upi-mail]', credit.ref, credit.amount, r.duplicate ? 'duplicate' : r.matched ? 'matched' : 'unmatched');
  return send(res, 200, r);
}

export default handler(['POST'], async (req, res) => {
  if (req.query?.mail) return upiMail(req, res);
  const rawBody = await readRawBody(req);
  const ok = verifyWebhookSignature({
    rawBody,
    signature: req.headers['x-razorpay-signature'],
    secret: env('RAZORPAY_WEBHOOK_SECRET'),
  });
  if (!ok) throw new HttpError(400, 'Invalid signature');

  const event = JSON.parse(rawBody || '{}');

  // WhatsApp orders are paid through a Razorpay Payment Link.
  if (event?.event === 'payment_link.paid') {
    const linkId = event?.payload?.payment_link?.entity?.id;
    if (!linkId) return send(res, 200, { ignored: 'no link' });
    await settlePaymentLink({ admin: adminClient(), linkId });
    return send(res, 200, { ok: true, link: true });
  }

  if (event?.event !== 'payment.captured' && event?.event !== 'order.paid') {
    return send(res, 200, { ignored: event?.event || 'unknown' });
  }

  const orderId = event?.payload?.order?.entity?.id || event?.payload?.payment?.entity?.order_id;
  if (!orderId) return send(res, 200, { ignored: 'no order' });

  // DocuFast Delivery bookings carry shipment_id in the order notes; everything else is an application payment.
  const order = await razorpay(`/orders/${encodeURIComponent(orderId)}`);
  if (order?.notes?.shipment_id) {
    await settleShipmentOrder({ admin: adminClient(), order });
    return send(res, 200, { ok: true, shipment: true });
  }
  // Orders made by a Payment Link carry no payments row of their own; payment_link.paid settles those.
  if (!order?.notes?.payment_row_id) return send(res, 200, { ignored: 'not an app order' });
  await settleOrder({ admin: adminClient(), orderId });
  send(res, 200, { ok: true });
});
