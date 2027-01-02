// Shared server-side helpers for the Razorpay payment endpoints.
// Files starting with "_" are NOT exposed as routes by Vercel.
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { sendBrevo, layout, siteBase, inr, istDate } from './mail.js';
import { pushToUser, pushToAdmins } from './push.js';
import { guardedFetch, ServiceDown } from './breaker.js';

export function env(name) {
  const v = process.env[name];
  if (!v) throw new HttpError(500, `Server is missing environment variable ${name}`);
  return v;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Service-role client: bypasses RLS. Server only – never ship this key to the browser. */
export function adminClient() {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Identify the logged-in customer from the Bearer token the browser sends. */
export async function requireUser(req, admin) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Please log in again');
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, 'Please log in again');
  return data.user;
}

// ---------------------------------------------------------------------------
// Razorpay Payment Gateway (Orders API)
// rzp_test_* keys = test mode, rzp_live_* keys = live mode. No extra env switch needed.
// ---------------------------------------------------------------------------
export function razorpayMode() {
  return String(process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_live_') ? 'live' : 'test';
}

export async function razorpay(path, init = {}, fetchImpl = (u, i) => guardedFetch('Payments (Razorpay)', u, i, 15000)) {
  const auth = Buffer.from(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`).toString('base64');
  const res = await fetchImpl(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
      ...(init.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[razorpay]', res.status, JSON.stringify(body));
    if (res.status === 401) {
      throw new HttpError(
        502,
        `Payment gateway rejected our keys (mode: ${razorpayMode()}). Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are a matching pair.`
      );
    }
    throw new HttpError(502, body?.error?.description || 'Payment gateway error');
  }
  return body;
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Webhook signature: hex( HMAC_SHA256(rawBody, webhook_secret) ) from header x-razorpay-signature */
export function verifyWebhookSignature({ rawBody, signature, secret }) {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

/** Checkout callback signature: hex( HMAC_SHA256(order_id + "|" + payment_id, key_secret) ) */
export function verifyCheckoutSignature({ orderId, paymentId, signature, secret }) {
  if (!orderId || !paymentId || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

/** Razorpay receipts are max 40 chars. We store the payments-row id in order notes (see create-order). */
export function makeReceipt(paymentRowId) {
  return `df_${String(paymentRowId).replace(/-/g, '')}`.slice(0, 40);
}

export async function readRawBody(req) {
  // Read the stream first (never touch req.body before this: Vercel parses it lazily).
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (raw) return raw;
  // Fallback if the platform already consumed the stream.
  const b = req.body;
  if (Buffer.isBuffer(b)) return b.toString('utf8');
  if (typeof b === 'string') return b;
  if (b && typeof b === 'object') return JSON.stringify(b);
  return '';
}

export async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const raw = typeof req.body === 'string' ? req.body : await readRawBody(req);
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

export function send(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

/** The caller's IP address as Vercel reports it. */
export function clientIp(req) {
  return String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}

/**
 * Shared rate limit (database function rate_hit, migration 023). Counts one hit for `key` and returns
 * false once it has gone over `max` inside `windowSeconds`. If the check itself fails it lets the
 * request through, so a database hiccup never blocks customers or the bots.
 */
export async function rateLimit(admin, key, max, windowSeconds) {
  try {
    const { data, error } = await admin.rpc('rate_hit', { p_key: String(key).slice(0, 200), p_max: max, p_window_seconds: windowSeconds });
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}

/** Same as rateLimit, but answers 429 "Too many requests" when the limit is used up. */
export async function limitOrThrow(admin, key, max, windowSeconds) {
  if (!(await rateLimit(admin, key, max, windowSeconds))) {
    throw new HttpError(429, 'Too many requests. Please wait a few minutes and try again.');
  }
}

/** Wrap a handler so thrown HttpErrors become clean JSON responses. */
export function handler(methods, fn) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) {
        res.setHeader('Allow', methods.join(', '));
        throw new HttpError(405, 'Method not allowed');
      }
      await fn(req, res);
    } catch (e) {
      if (e instanceof ServiceDown) e = new HttpError(503, e.message);   // a paused outside service: say so plainly
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error('[api]', e);
      send(res, status, { error: status === 500 && !(e instanceof HttpError) ? 'Internal error' : e.message });
    }
  };
}

/**
 * Mark a payment as Paid after Razorpay confirms it.
 *
 * The source of truth is Razorpay itself: we fetch the order with our secret key and
 * check (a) it is paid, (b) it belongs to a payments row (via notes), (c) the amount
 * equals what we charge. Nothing the browser sends is trusted. Idempotent: the browser
 * callback and the webhook may both call it.
 */
export async function getOrderRow({ admin, orderId, fetchImpl = fetch }) {
  if (!/^order_[A-Za-z0-9]+$/.test(String(orderId || ''))) throw new HttpError(400, 'Invalid order id');
  const order = await razorpay(`/orders/${encodeURIComponent(orderId)}`, {}, fetchImpl);
  const rowId = order?.notes?.payment_row_id;
  if (!rowId) throw new HttpError(400, 'Order is not linked to a payment');
  const { data: pay, error } = await admin.from('payments').select('*').eq('id', rowId).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!pay) throw new HttpError(404, 'Payment record not found');
  return { order, pay };
}

export async function settleOrder({ admin, orderId, fetchImpl = fetch }) {
  const { order, pay } = await getOrderRow({ admin, orderId, fetchImpl });

  if (pay.status === 'Paid') return { alreadyPaid: true, payment: pay };
  if (pay.status === 'Refunded') throw new HttpError(409, 'Payment was refunded');

  const expected = Math.round(Number(pay.total) * 100);
  if (order.status !== 'paid' || Number(order.amount_paid) !== expected || order.currency !== 'INR') {
    throw new HttpError(400, 'Payment not completed or amount mismatch');
  }

  // Find the captured attempt (for the record only).
  let rzpPaymentId = null;
  try {
    const list = await razorpay(`/orders/${encodeURIComponent(orderId)}/payments`, {}, fetchImpl);
    const ok = (list?.items || []).find((p) => p.status === 'captured');
    rzpPaymentId = ok?.id || null;
  } catch {
    /* not critical */
  }

  return markPaid({ admin, pay, orderId, rzpPaymentId });
}

/**
 * Mark a payment made through a Razorpay Payment Link (sent on WhatsApp) as Paid.
 * Same rules: Razorpay is asked directly, and the link must be paid in full for this payments row.
 */
export async function settlePaymentLink({ admin, linkId, fetchImpl = fetch }) {
  if (!/^plink_[A-Za-z0-9]+$/.test(String(linkId || ''))) throw new HttpError(400, 'Invalid payment link id');
  const link = await razorpay(`/payment_links/${encodeURIComponent(linkId)}`, {}, fetchImpl);
  const rowId = link?.notes?.payment_row_id;
  if (!rowId) throw new HttpError(400, 'Payment link is not linked to a payment');
  const { data: pay, error } = await admin.from('payments').select('*').eq('id', rowId).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!pay) throw new HttpError(404, 'Payment record not found');
  if (pay.status === 'Paid') return { alreadyPaid: true, payment: pay };
  if (pay.status === 'Refunded') throw new HttpError(409, 'Payment was refunded');
  const expected = Math.round(Number(pay.total) * 100);
  if (link.status !== 'paid' || Number(link.amount_paid) !== expected || link.currency !== 'INR') {
    throw new HttpError(400, 'Payment not completed or amount mismatch');
  }
  const captured = (link.payments || []).find((p) => p.status === 'captured');
  return markPaid({ admin, pay, orderId: link.order_id || null, rzpPaymentId: captured?.payment_id || null });
}

export async function markPaid({ admin, pay, orderId = null, rzpPaymentId = null, method = 'razorpay', utr = null }) {
  const { data: updated, error: upErr } = await admin
    .from('payments')
    .update({
      status: 'Paid',
      payment_method: method,
      ...(method === 'razorpay' ? { razorpay_order_id: orderId, razorpay_payment_id: rzpPaymentId } : {}),
      ...(utr ? { utr, upi_ref: utr } : {}),
      paid_at: new Date().toISOString(),
    })
    .eq('id', pay.id)
    .in('status', ['Pending', 'Failed'])
    .select()
    .maybeSingle();
  if (upErr) throw new HttpError(500, upErr.message);

  // Same behaviour as the admin "Verify" button: move the application into review.
  if (pay.application_id) {
    await admin
      .from('applications')
      .update({ status: 'Under Review' })
      .eq('id', pay.application_id)
      .in('status', ['Draft', 'Submitted', 'Checking']);
  }
  // WhatsApp orders: confirm the payment in the same chat (best effort).
  if (updated && pay.application_id) {
    try {
      const { data: app } = await admin.from('applications').select('source, reference, service_name, form_data').eq('id', pay.application_id).maybeSingle();
      if (app?.source === 'instagram' && app.form_data?.instagram) {
        const { igConfigured } = await import('./instagram.js');
        if (igConfigured()) {
          const { paymentOnInstagram } = await import('./wa-bot.js');
          await paymentOnInstagram(admin, app, updated);
        }
      }
      if (app?.source === 'whatsapp' && app.form_data?.whatsapp) {
        const { sendMessage, text, buttons, waConfigured } = await import('./whatsapp.js');
        if (waConfigured()) {
          // The receipt goes in the chat (WhatsApp customers have no e-mail with us).
          const { receiptText } = await import('./wa-bot.js');
          const { logMessage } = await import('./wa-inbox.js');
          const body = receiptText(app, updated, app.form_data.language === 'te' ? 'te' : 'en');
          await sendMessage(app.form_data.whatsapp, buttons(body, [{ id: 'orders', title: 'My orders' }, { id: 'menu', title: 'Menu' }]));
          await logMessage(admin, app.form_data.whatsapp, 'out', body, 'bot');
        }
      }
    } catch (e) {
      console.error('[wa-paid]', e?.message || e);
    }
  }

  // Phone notifications (best effort; never block the payment).
  if (updated) {
    try {
      await pushToUser(admin, pay.created_by_id, {
        title: 'Payment received',
        body: `₹${pay.total} for ${pay.application_ref}. Your application is now under review.`,
        url: `/applications/${pay.application_id}`,
        tag: `pay-${pay.id}`,
      });
      await pushToAdmins(admin, {
        title: 'New paid order',
        body: `${pay.customer_name} · ${pay.service_name} · ₹${pay.total}`,
        url: `/admin-orders/${pay.application_id}`,
        tag: `order-${pay.id}`,
      });
    } catch (e) {
      console.error('[push]', e);
    }
  }

  // Payment receipt for the customer (best effort; never blocks the payment).
  if (updated) {
    try {
      let to = updated.customer_email;
      if (!to && updated.created_by_id) to = (await admin.auth.admin.getUserById(updated.created_by_id)).data?.user?.email;
      const p = updated;
      await sendBrevo({
        to,
        subject: `Payment received – ${inr(p.total)} for ${p.service_name} (${p.application_ref})`,
        tags: ['payment-receipt'], template: 'payment_received',
        vars: { total: inr(p.total), service: p.service_name, ref: p.application_ref },
        mail: layout({
          preheader: `We received ${inr(p.total)}. Your application is now under review.`,
          badge: 'Payment received', tone: 'success',
          title: 'Thank you, your payment is confirmed',
          name: p.customer_name,
          lines: [`We have received your payment for ${p.service_name}. Your application is now with our team for review, and we will keep you updated at every step.`],
          rows: [
            ['Application', p.application_ref],
            ['Service', p.service_name],
            ...(Number(p.government_fee) ? [['Government fee', inr(p.government_fee)]] : []),
            ...(Number(p.service_charge) ? [['Service charge', inr(p.service_charge)]] : []),
            ...(Number(p.other_charges) ? [['Other charges', inr(p.other_charges)]] : []),
            ['Total paid', inr(p.total)],
            ['Paid on', istDate(p.paid_at || new Date())],
            ['Payment ID', p.razorpay_payment_id || p.razorpay_order_id || p.reference],
          ],
          button: { url: `${siteBase()}/applications${p.application_id ? `/${p.application_id}` : ''}`, label: 'Track my application' },
          fine: 'This e-mail confirms your payment. It is not a tax invoice. Keep it for your records.',
        }),
      });
    } catch (e) {
      console.error('[receipt-mail]', e);
    }
  }

  // Tell the owner a new paid order arrived (best effort; never blocks the payment).
  if (updated && process.env.MAIL_ADMIN_COPY) {
    try {
      await sendBrevo({
        to: process.env.MAIL_ADMIN_COPY,
        subject: `New paid order – ${inr(pay.total)} · ${pay.service_name} (${pay.application_ref})`,
        tags: ['staff', 'new-order'], template: 'staff_new_order',
        vars: { amount: inr(pay.total), service: pay.service_name, ref: pay.application_ref, customer: pay.customer_name },
        mail: layout({
          staff: true,
          preheader: `${pay.customer_name} paid ${inr(pay.total)} for ${pay.service_name}`,
          badge: 'New order', tone: 'brand',
          title: `${inr(pay.total)} received`,
          lines: [`${pay.customer_name} has paid for ${pay.service_name}. The application has moved to Under Review.`],
          rows: [['Customer', pay.customer_name], ['Service', pay.service_name], ['Application', pay.application_ref], ['Amount', inr(pay.total)]],
          button: { url: `${siteBase()}/admin-orders${pay.application_id ? `/${pay.application_id}` : ''}`, label: 'Open order' },
        }),
      });
    } catch (e) {
      console.error('[new-order-mail]', e);
    }
  }
  return { alreadyPaid: false, payment: updated || pay };
}
