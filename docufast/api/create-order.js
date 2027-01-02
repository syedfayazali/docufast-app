// POST /api/create-order   body: { application_id }   header: Authorization: Bearer <supabase access token>
// Creates a Razorpay order for the logged-in customer's pending payment.
import {
  adminClient, requireUser, razorpay, razorpayMode, makeReceipt, env, handler, readJson, send, HttpError, limitOrThrow,
} from './_lib/core.js';
import { accountLast4, matchCreditByHand, matchPayment } from './_lib/upi.js';
import { getBusinessUpi } from './_lib/upi-config.js';

export default handler(['POST'], async (req, res) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  await limitOrThrow(admin, `order:${user.id}`, 20, 600);
  const body = await readJson(req);
  const { application_id } = body;
  if (body.method === 'upi-match') return upiMatch(admin, user, body, res);
  if (!application_id) throw new HttpError(400, 'application_id is required');

  const { data: pay, error } = await admin
    .from('payments')
    .select('*')
    .eq('application_id', application_id)
    .maybeSingle();
  if (error) { console.error('[create-order]', error.message); throw new HttpError(500, 'Could not load this payment. Please try again.'); }
  if (!pay || pay.created_by_id !== user.id) throw new HttpError(404, 'Payment not found');
  if (pay.status === 'Paid') throw new HttpError(409, 'This payment is already complete');
  if (pay.status === 'Refunded') throw new HttpError(409, 'This payment was refunded');

  if (body.method === 'upi-check') { const u = await getBusinessUpi(admin); return send(res, 200, { on: !!(u && accountLast4()) }); }
  if (body.method === 'upi') return upiStart(admin, pay, body, res);
  if (body.method === 'upi-result') return upiResult(admin, pay, body, res);
  if (body.method === 'upi-claim') return upiClaim(admin, pay, body, res);

  const amountPaise = Math.round(Number(pay.total) * 100); // Razorpay amounts are in paise
  if (!Number.isFinite(amountPaise) || amountPaise < 100) throw new HttpError(400, 'Nothing to pay for this application');

  // Optional prefill for the checkout window.
  const { data: app } = await admin.from('applications').select('customer_mobile').eq('id', application_id).maybeSingle();
  const phone = String(app?.customer_mobile || '').replace(/\D/g, '').slice(-10);

  const order = await razorpay('/orders', {
    method: 'POST',
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: makeReceipt(pay.id),
      // notes are how we find the payments row again (verify + webhook)
      notes: {
        payment_row_id: pay.id,
        application_id: String(application_id),
        service: String(pay.service_name || '').slice(0, 100),
      },
    }),
  });

  await admin.from('payments').update({ razorpay_order_id: order.id }).eq('id', pay.id);

  send(res, 200, {
    mode: razorpayMode(),
    key_id: env('RAZORPAY_KEY_ID'), // public key id, safe for the browser
    order_id: order.id,
    amount: order.amount,
    currency: order.currency,
    prefill: {
      name: pay.customer_name || '',
      email: pay.customer_email || user.email || '',
      contact: phone.length === 10 ? phone : '',
    },
  });
});

// DocuFast Pay (method: 'upi'): the customer tapped a UPI app (or the QR). They pay the exact price;
// we note when they started, which app and whose account it comes from, as clues for the bank e-mail.
const APPS = ['gpay', 'phonepe', 'paytm', 'bhim', 'amazonpay', 'cred', 'other', 'qr'];
async function upiStart(admin, pay, body, res) {
  const upi = await getBusinessUpi(admin);
  if (!upi || !accountLast4()) throw new HttpError(503, 'UPI payment is not available right now. Please try again later.');
  const amount = Math.round(Number(pay.total) * 100) / 100;
  if (!(amount >= 1)) throw new HttpError(400, 'Nothing to pay for this application');
  const app = APPS.includes(body.app) ? body.app : 'other';
  const payer = String(body.payer_name || '').replace(/[^A-Za-z .]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || null;
  const now = Date.now();
  const { error } = await admin.from('payments').update({
    upi_amount: amount, upi_started_at: new Date(now).toISOString(), upi_expires_at: new Date(now + 30 * 60e3).toISOString(),
    upi_app: app, ...(payer ? { upi_payer_name: payer } : {}),
  }).eq('id', pay.id).eq('status', pay.status);
  if (error) { console.error('[upi-start]', error.message); throw new HttpError(503, 'Could not start the UPI payment. Please try again.'); }
  send(res, 200, { method: 'upi', upi_id: upi.id, payee: upi.name, mc: upi.mc, tr: upi.tr, amount: amount.toFixed(2), expires_at: new Date(now + 30 * 60e3).toISOString(), note: `DocuFast ${pay.application_ref || ''}`.trim() });
}

// DocuFast app (Android): what the UPI app reported back. A 12-digit reference is the strongest clue.
async function upiResult(admin, pay, body, res) {
  const ref = String(body.ref || '');
  const status = String(body.status || '').toLowerCase().slice(0, 20);
  if (!/^\d{12}$/.test(ref) || /fail|declin/.test(status)) return send(res, 200, { paid: false, status });
  if (!pay.upi_started_at) throw new HttpError(409, 'Start the UPI payment first');
  await admin.from('payments').update({ upi_client_ref: ref }).eq('id', pay.id).eq('status', 'Pending');
  const paid = await matchPayment(admin, { ...pay, upi_client_ref: ref });
  send(res, 200, { paid });
}

// "Already paid?" The customer typed the last 4 digits of the UPI reference (5 tries per payment).
async function upiClaim(admin, pay, body, res) {
  const last4 = String(body.last4 || '').replace(/\D/g, '');
  if (last4.length !== 4) throw new HttpError(400, 'Enter the last 4 digits of the UPI reference number');
  if (!pay.upi_started_at) throw new HttpError(409, 'Start the UPI payment first');
  if ((pay.upi_claim_tries || 0) >= 5) throw new HttpError(429, 'Too many tries. We will confirm your payment from the bank, or call us.');
  await admin.from('payments').update({ upi_claim4: last4, upi_claim_tries: (pay.upi_claim_tries || 0) + 1 }).eq('id', pay.id).eq('status', 'Pending');
  const paid = await matchPayment(admin, { ...pay, upi_claim4: last4 });
  send(res, 200, { paid, waiting: !paid });
}

// Office (admins only): confirm an unmatched UPI credit for an order by hand.
async function upiMatch(admin, user, body, res) {
  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
  if (!body.credit_id || !body.payment_id) throw new HttpError(400, 'credit_id and payment_id are required');
  send(res, 200, await matchCreditByHand(admin, String(body.credit_id), String(body.payment_id)));
}
