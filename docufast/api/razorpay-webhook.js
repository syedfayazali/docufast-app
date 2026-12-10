// POST /api/razorpay-webhook
// Safety net: marks the payment Paid even if the customer closed the browser right after paying.
// Razorpay Dashboard -> Account & Settings -> Webhooks -> add URL, events: payment.captured, order.paid,
// payment_link.paid (WhatsApp payment links), and set a webhook secret (=> RAZORPAY_WEBHOOK_SECRET).
import { adminClient, env, handler, readRawBody, send, HttpError, verifyWebhookSignature, settleOrder, settlePaymentLink, razorpay } from './_lib/core.js';
import { settleShipmentOrder } from './_lib/shipping.js';

// We need the untouched raw body to check the signature.
export const config = { api: { bodyParser: false } };

export default handler(['POST'], async (req, res) => {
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
