// DocuFast Delivery (parcels sent via India Post): pricing and payment settlement. Server only.
import { HttpError, razorpay } from './core.js';
import { pushToUser, pushToAdmins } from './push.js';
import { sendBrevo, shell, esc, siteBase } from './mail.js';

/** DocuFast's own fee per booking, shown separately from postage. */
export const DELIVERY_FEE_INR = 20;

/** Every booking is handed over at the DocuFast office, so this is the origin. */
export const ORIGIN_PIN = '509001';
/** PIN codes treated as "Local" (inside Mahabubnagar town). Edit if India Post's counter says otherwise. */
export const LOCAL_PINS = ['509001', '509002'];
/** Out-of-state metro cities, by PIN prefix (Delhi, Mumbai, Kolkata, Chennai, Bengaluru). */
const METRO_PREFIXES = ['11', '400', '401', '402', '700', '600', '560'];

export const SERVICES = {
  speed_post_parcel: { label: 'DocuFast Express', carrier: 'India Post Speed Post' },
  india_post_parcel: { label: 'DocuFast Economy', carrier: 'India Post Parcel' },
};
export const MAX_WEIGHT_G = 35000;

const PIN_RE = /^[1-9][0-9]{5}$/;

/**
 * Zone from Mahabubnagar to the receiver's PIN code. This is an estimate: India Post's counter
 * decides the final zone, and the admin corrects it when booking (top-up or refund of the difference).
 */
export function zoneFor(toPin) {
  if (!PIN_RE.test(String(toPin || ''))) throw new HttpError(400, 'Enter a valid 6-digit PIN code');
  const pin = String(toPin);
  if (LOCAL_PINS.includes(pin)) return 'local';
  if (pin.startsWith('50')) return 'state'; // Telangana PIN codes start with 50
  if (METRO_PREFIXES.some((p) => pin.startsWith(p))) return 'metro';
  return 'other';
}

/** Postage in rupees for a weight in grams, from the postal_rates table (latest effective rates). */
export async function postageFor(admin, service, zone, grams) {
  if (!SERVICES[service]) throw new HttpError(400, 'Unknown service');
  const g = Math.round(Number(grams));
  if (!Number.isFinite(g) || g < 1) throw new HttpError(400, 'Enter the weight');
  if (g > MAX_WEIGHT_G) throw new HttpError(400, 'India Post accepts parcels up to 35 kg');

  const { data, error } = await admin
    .from('postal_rates')
    .select('up_to_g, rate_inr, effective_from')
    .eq('service', service)
    .eq('zone', zone)
    .lte('effective_from', new Date().toISOString().slice(0, 10))
    .order('effective_from', { ascending: false });
  if (error) throw new HttpError(500, error.message);
  const latest = data?.[0]?.effective_from;
  const rows = (data || []).filter((r) => r.effective_from === latest);
  const slabs = rows.filter((r) => r.up_to_g != null).sort((a, b) => a.up_to_g - b.up_to_g);
  const extra = rows.find((r) => r.up_to_g == null);
  if (!slabs.length) throw new HttpError(500, 'Rates are not set up yet');

  const slab = slabs.find((s) => g <= s.up_to_g);
  if (slab) return { postage: Number(slab.rate_inr), slab: slab.up_to_g, effective_from: latest };
  const top = slabs[slabs.length - 1];
  if (!extra) throw new HttpError(400, 'Weight is above the rate card');
  const extraKg = Math.ceil((g - top.up_to_g) / 1000);
  return { postage: Number(top.rate_inr) + extraKg * Number(extra.rate_inr), slab: top.up_to_g + extraKg * 1000, effective_from: latest };
}

export async function quote(admin, { service, to_pin, weight_g }) {
  const zone = zoneFor(to_pin);
  const p = await postageFor(admin, service, zone, weight_g);
  return {
    service,
    service_label: SERVICES[service].label,
    carrier: SERVICES[service].carrier,
    zone,
    slab_g: p.slab,
    postage_inr: p.postage,
    fee_inr: DELIVERY_FEE_INR,
    total_inr: p.postage + DELIVERY_FEE_INR,
    rates_effective_from: p.effective_from,
  };
}

const ZONE_WORDS = { local: 'local', state: 'within Telangana', metro: 'metro city', other: 'other state' };
export const zoneLabel = (z) => ZONE_WORDS[z] || z;

/**
 * Mark a shipment paid once Razorpay confirms the order. Called by the browser (verify) and by the
 * webhook; idempotent. Handles the first payment and a weight top-up (notes.kind = 'topup').
 */
export async function settleShipmentOrder({ admin, order }) {
  const shipmentId = order?.notes?.shipment_id;
  if (!shipmentId) throw new HttpError(400, 'Order is not linked to a shipment');
  const { data: s, error } = await admin.from('shipments').select('*').eq('id', shipmentId).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!s) throw new HttpError(404, 'Shipment not found');
  if (order.status !== 'paid' || order.currency !== 'INR') throw new HttpError(400, 'Payment not completed');

  const isTopup = order?.notes?.kind === 'topup';
  if (isTopup) {
    if (s.topup_order_id !== order.id) throw new HttpError(400, 'Top-up order does not match');
    if (Number(order.amount_paid) !== Math.round(Number(s.topup_inr) * 100)) throw new HttpError(400, 'Amount mismatch');
    if (s.status !== 'Top-up due') return { already: true, shipment: s };
    const { data: up } = await admin.from('shipments')
      .update({ total_inr: Number(s.total_inr) + Number(s.topup_inr), topup_inr: 0, topup_order_id: null })
      .eq('id', s.id).eq('status', 'Top-up due').select().maybeSingle();
    if (up) {
      await admin.from('shipment_events').insert({ shipment_id: s.id, status: 'Received', message: `Top-up of ₹${s.topup_inr} paid. We will send it now.` });
      await pushToAdmins(admin, { title: 'Top-up paid', body: `${s.reference} · ₹${s.topup_inr}`, url: `/admin-shipments/${s.id}`, tag: `ship-${s.id}` });
    }
    return { already: !up, shipment: up || s };
  }

  if (s.payment_status === 'Paid') return { already: true, shipment: s };
  if (s.razorpay_order_id !== order.id) throw new HttpError(400, 'Order does not match');
  if (Number(order.amount_paid) !== Math.round(Number(s.total_inr) * 100)) throw new HttpError(400, 'Amount mismatch');

  let paymentId = null;
  try {
    const list = await razorpay(`/orders/${encodeURIComponent(order.id)}/payments`);
    paymentId = (list?.items || []).find((p) => p.status === 'captured')?.id || null;
  } catch { /* record only */ }

  const { data: up, error: upErr } = await admin.from('shipments')
    .update({ payment_status: 'Paid', paid_at: new Date().toISOString(), razorpay_payment_id: paymentId })
    .eq('id', s.id).eq('payment_status', 'Pending').select().maybeSingle();
  if (upErr) throw new HttpError(500, upErr.message);
  if (!up) return { already: true, shipment: s };

  await admin.from('shipment_events').insert({
    shipment_id: s.id, status: 'Paid',
    message: `₹${s.total_inr} paid (postage ₹${s.postage_inr} + DocuFast fee ₹${s.fee_inr}). Bring your parcel to the DocuFast office.`,
  });
  try {
    await pushToUser(admin, s.created_by_id, {
      title: 'Booking confirmed', body: `${s.reference} · bring your parcel to the DocuFast office.`, url: `/shipments/${s.id}`, tag: `ship-${s.id}`,
    });
    await pushToAdmins(admin, {
      title: 'New delivery booking', body: `${s.reference} · ${s.sender_name} → ${s.receiver_pin} · ₹${s.total_inr}`, url: `/admin-shipments/${s.id}`, tag: `ship-${s.id}`,
    });
  } catch (e) { console.error('[push]', e); }
  if (process.env.MAIL_ADMIN_COPY) {
    try {
      await sendBrevo({
        to: process.env.MAIL_ADMIN_COPY,
        subject: `New delivery booking – ${s.reference} (₹${s.total_inr})`,
        html: shell({
          heading: 'New delivery booking',
          intro: `${s.sender_name} paid ₹${s.total_inr} for ${SERVICES[s.service]?.label || s.service} to PIN ${s.receiver_pin}.`,
          bodyHtml: `<p style="font-size:14px">Reference <b>${esc(s.reference)}</b> · declared weight ${s.declared_weight_g} g</p>`,
          buttonUrl: `${siteBase()}/admin-shipments/${s.id}`,
          buttonLabel: 'Open shipment',
        }),
      });
    } catch (e) { console.error('[ship-mail]', e); }
  }
  return { already: false, shipment: up };
}

/** Push + e-mail one status update to the customer. Returns what was sent. */
export async function notifyEvent(admin, ev, s) {
  const label = SERVICES[s.service]?.label || 'DocuFast Delivery';
  const line = [ev.status, ev.place].filter(Boolean).join(' · ');
  const push = await pushToUser(admin, s.created_by_id, {
    title: `${label}: ${ev.status}`, body: `${s.reference}${ev.place ? ` · ${ev.place}` : ''}${ev.message ? ` – ${ev.message}` : ''}`.slice(0, 180),
    url: `/shipments/${s.id}`, tag: `ship-${s.id}`,
  });
  let mail = { sent: false };
  const to = s.customer_email;
  if (to) {
    try {
      const track = s.tracking_number
        ? `<p style="font-size:14px">India Post article no. <b>${esc(s.tracking_number)}</b></p>` : '';
      mail = await sendBrevo({
        to,
        subject: `${ev.status} – ${s.reference}`,
        html: shell({
          heading: line,
          intro: `Hello ${esc(s.sender_name)}, here is an update on your ${esc(label)} shipment to ${esc(s.receiver_name)} (${esc(s.receiver_pin)}).`,
          bodyHtml: `${ev.message ? `<p style="font-size:14px;white-space:pre-line">${esc(ev.message)}</p>` : ''}${track}<p style="font-size:12px;color:#64748b">DocuFast books your item with India Post and is not India Post itself.</p>`,
          buttonUrl: `${siteBase()}/shipments/${s.id}`,
          buttonLabel: 'Track shipment',
        }),
      });
    } catch (e) { console.error('[ship-mail]', e); }
  }
  await admin.from('shipment_events').update({ notified_at: new Date().toISOString() }).eq('id', ev.id);
  return { push, mail };
}
