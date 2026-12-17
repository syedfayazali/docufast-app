// POST /api/shipments   { action, ... }
// DocuFast Delivery (parcels sent via India Post). One function for every action, because the
// Vercel Hobby plan allows 12. The price is always worked out here, never taken from the browser.
//
//   quote         { service, to_pin, weight_g }                         anyone
//   create        { service, weight_g, contents, ... addresses }       customer -> Razorpay order
//   verify        { order_id, payment_id?, signature? }                customer, after checkout
//   pay-booking   { shipment_id }                                      customer, booking not paid yet
//   pay-topup     { shipment_id }                                      customer -> Razorpay order
//   weigh         { shipment_id, real_weight_g, zone? }                admin
//   update        { shipment_id, status, place?, message?, tracking_number?, postage_paid_inr?, notify? }  admin
import {
  adminClient, requireUser, razorpay, razorpayMode, env, handler, readJson, send, HttpError, verifyCheckoutSignature, limitOrThrow, clientIp,
} from './_lib/core.js';
import { quote, postageFor, settleShipmentOrder, notifyEvent, SERVICES, ORIGIN_PIN } from './_lib/shipping.js';

const ADMIN_STATUSES = ['Received', 'Booked', 'In transit', 'Out for delivery', 'Delivered', 'Not delivered', 'Returned', 'Cancelled'];

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const phone10 = (v) => String(v ?? '').replace(/\D/g, '').slice(-10);

async function requireAdmin(req, admin) {
  const user = await requireUser(req, admin);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
  return user;
}

async function loadShipment(admin, id) {
  if (!id) throw new HttpError(400, 'shipment_id is required');
  const { data, error } = await admin.from('shipments').select('*').eq('id', String(id)).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(404, 'Shipment not found');
  return data;
}

async function makeOrder({ amountInr, receipt, notes, prefill }) {
  const amount = Math.round(Number(amountInr) * 100);
  if (!Number.isFinite(amount) || amount < 100) throw new HttpError(400, 'Nothing to pay');
  const order = await razorpay('/orders', {
    method: 'POST',
    body: JSON.stringify({ amount, currency: 'INR', receipt: String(receipt).slice(0, 40), notes }),
  });
  return {
    mode: razorpayMode(), key_id: env('RAZORPAY_KEY_ID'),
    order_id: order.id, amount: order.amount, currency: order.currency, prefill,
  };
}

const actions = {
  async quote(req, admin, body) {
    return quote(admin, { service: body.service, to_pin: body.to_pin, weight_g: body.weight_g });
  },

  async create(req, admin, b) {
    const user = await requireUser(req, admin);
    const q = await quote(admin, { service: b.service, to_pin: b.receiver_pin, weight_g: b.weight_g });
    const row = {
      created_by_id: user.id,
      customer_name: clean(b.sender_name, 120),
      customer_email: user.email || null,
      sender_name: clean(b.sender_name, 120),
      sender_phone: phone10(b.sender_phone),
      sender_address: clean(b.sender_address, 400),
      sender_pin: clean(b.sender_pin, 6) || ORIGIN_PIN,
      receiver_name: clean(b.receiver_name, 120),
      receiver_phone: phone10(b.receiver_phone),
      receiver_address: clean(b.receiver_address, 400),
      receiver_pin: clean(b.receiver_pin, 6),
      contents: clean(b.contents, 200),
      declared_value_inr: Math.max(0, Number(b.declared_value_inr) || 0),
      size_note: clean(b.size_note, 60) || null,
      declared_weight_g: Math.round(Number(b.weight_g)),
      service: q.service,
      zone: q.zone,
      postage_inr: q.postage_inr,
      fee_inr: q.fee_inr,
      total_inr: q.total_inr,
    };
    if (!b.agreed) throw new HttpError(400, 'Please confirm the parcel has no restricted items');
    for (const [k, label] of [['sender_name', 'your name'], ['receiver_name', "the receiver's name"], ['contents', 'what is inside'], ['receiver_address', "the receiver's address"], ['sender_address', 'your address']]) {
      if (!row[k] || row[k].length < 2) throw new HttpError(400, `Please enter ${label}`);
    }
    if (row.sender_phone.length !== 10) throw new HttpError(400, 'Enter your 10-digit mobile number');
    if (row.receiver_phone.length !== 10) throw new HttpError(400, "Enter the receiver's 10-digit mobile number");

    const { data: s, error } = await admin.from('shipments').insert(row).select().single();
    if (error) throw new HttpError(400, error.message);

    const checkout = await makeOrder({
      amountInr: s.total_inr,
      receipt: `ship_${s.id.replace(/-/g, '')}`,
      notes: { shipment_id: s.id, kind: 'booking', reference: s.reference },
      prefill: { name: s.sender_name, email: user.email || '', contact: s.sender_phone },
    });
    await admin.from('shipments').update({ razorpay_order_id: checkout.order_id }).eq('id', s.id);
    return { shipment_id: s.id, reference: s.reference, ...checkout };
  },

  async verify(req, admin, b) {
    const user = await requireUser(req, admin);
    const orderId = String(b.order_id || '');
    if (!/^order_[A-Za-z0-9]+$/.test(orderId)) throw new HttpError(400, 'Invalid order id');
    if (b.signature || b.payment_id) {
      const ok = verifyCheckoutSignature({ orderId, paymentId: b.payment_id, signature: b.signature, secret: env('RAZORPAY_KEY_SECRET') });
      if (!ok) throw new HttpError(400, 'Invalid payment signature');
    }
    const order = await razorpay(`/orders/${encodeURIComponent(orderId)}`);
    const s = await loadShipment(admin, order?.notes?.shipment_id);
    if (s.created_by_id !== user.id) throw new HttpError(403, 'Not your shipment');
    const r = await settleShipmentOrder({ admin, order });
    return { shipment_id: s.id, status: r.shipment.status, payment_status: r.shipment.payment_status };
  },

  // Pay for a booking whose payment window was closed earlier (re-uses the same Razorpay order).
  async 'pay-booking'(req, admin, b) {
    const user = await requireUser(req, admin);
    const s = await loadShipment(admin, b.shipment_id);
    if (s.created_by_id !== user.id) throw new HttpError(403, 'Not your shipment');
    if (s.payment_status !== 'Pending' || s.status === 'Cancelled') throw new HttpError(409, 'Nothing to pay for this booking');
    const prefill = { name: s.sender_name, email: user.email || '', contact: s.sender_phone };
    if (s.razorpay_order_id) {
      const order = await razorpay(`/orders/${encodeURIComponent(s.razorpay_order_id)}`);
      if (order.status !== 'paid' && Number(order.amount) === Math.round(Number(s.total_inr) * 100)) {
        return { mode: razorpayMode(), key_id: env('RAZORPAY_KEY_ID'), order_id: order.id, amount: order.amount, currency: order.currency, prefill };
      }
    }
    const checkout = await makeOrder({
      amountInr: s.total_inr, receipt: `ship_${s.id.replace(/-/g, '')}`,
      notes: { shipment_id: s.id, kind: 'booking', reference: s.reference }, prefill,
    });
    await admin.from('shipments').update({ razorpay_order_id: checkout.order_id }).eq('id', s.id);
    return checkout;
  },

  async 'pay-topup'(req, admin, b) {
    const user = await requireUser(req, admin);
    const s = await loadShipment(admin, b.shipment_id);
    if (s.created_by_id !== user.id) throw new HttpError(403, 'Not your shipment');
    if (s.status !== 'Top-up due' || !(Number(s.topup_inr) > 0)) throw new HttpError(409, 'No top-up is due');
    const checkout = await makeOrder({
      amountInr: s.topup_inr,
      receipt: `topup_${s.id.replace(/-/g, '')}`,
      notes: { shipment_id: s.id, kind: 'topup', reference: s.reference },
      prefill: { name: s.sender_name, email: user.email || '', contact: s.sender_phone },
    });
    await admin.from('shipments').update({ topup_order_id: checkout.order_id }).eq('id', s.id);
    return checkout;
  },

  async weigh(req, admin, b) {
    const user = await requireAdmin(req, admin);
    const s = await loadShipment(admin, b.shipment_id);
    if (s.payment_status !== 'Paid') throw new HttpError(409, 'This booking is not paid yet');
    const grams = Math.round(Number(b.real_weight_g));
    const zone = ['local', 'state', 'metro', 'other'].includes(b.zone) ? b.zone : s.zone;
    const p = await postageFor(admin, s.service, zone, grams);
    const diff = Math.round((p.postage - Number(s.postage_inr)) * 100) / 100;

    const patch = { real_weight_g: grams, zone };
    let status = 'Received';
    let message = `Weighed ${grams} g at the DocuFast office.`;
    if (diff > 0) {
      status = 'Top-up due';
      patch.topup_inr = diff;
      patch.postage_inr = p.postage;
      message = `Weighed ${grams} g, which is in a higher slab. Please pay ₹${diff} more postage so we can send it.`;
    } else if (diff < 0) {
      patch.postage_inr = p.postage;
      patch.admin_note = [s.admin_note, `Refund due: ₹${-diff} (weighed ${grams} g, lower slab).`].filter(Boolean).join('\n').slice(0, 1000);
      message = `Weighed ${grams} g, which is in a lower slab. We will refund ₹${-diff}.`;
    }
    await admin.from('shipments').update(patch).eq('id', s.id);
    const { data: ev, error } = await admin.from('shipment_events')
      .insert({ shipment_id: s.id, status, message, created_by_id: user.id }).select().single();
    if (error) throw new HttpError(500, error.message);
    const fresh = await loadShipment(admin, s.id);
    const notified = await notifyEvent(admin, ev, fresh);
    return { shipment: fresh, diff_inr: diff, notified };
  },

  async update(req, admin, b) {
    const user = await requireAdmin(req, admin);
    const s = await loadShipment(admin, b.shipment_id);
    if (!ADMIN_STATUSES.includes(b.status)) throw new HttpError(400, 'Choose a status');
    if (s.payment_status !== 'Paid' && b.status !== 'Cancelled') throw new HttpError(409, 'This booking is not paid yet');

    const patch = {};
    const tn = clean(b.tracking_number, 20).replace(/\s/g, '').toUpperCase();
    if (tn) {
      if (!/^[A-Z0-9]{8,20}$/.test(tn)) throw new HttpError(400, 'Tracking number looks wrong');
      patch.tracking_number = tn;
    }
    if (b.postage_paid_inr !== undefined && b.postage_paid_inr !== '' && b.postage_paid_inr !== null) {
      const v = Number(b.postage_paid_inr);
      if (!Number.isFinite(v) || v < 0) throw new HttpError(400, 'Postage paid looks wrong');
      patch.postage_paid_inr = v;
    }
    if (b.status === 'Booked' && !(patch.tracking_number || s.tracking_number)) {
      throw new HttpError(400, 'Enter the India Post article number to mark it Booked');
    }
    if (Object.keys(patch).length) await admin.from('shipments').update(patch).eq('id', s.id);

    const { data: ev, error } = await admin.from('shipment_events').insert({
      shipment_id: s.id, status: b.status, place: clean(b.place, 120) || null, message: clean(b.message, 500) || null, created_by_id: user.id,
    }).select().single();
    if (error) throw new HttpError(500, error.message);
    const fresh = await loadShipment(admin, s.id);
    const notified = b.notify === false ? null : await notifyEvent(admin, ev, fresh);
    return { shipment: fresh, notified };
  },
};

export default handler(['POST'], async (req, res) => {
  const admin = adminClient();
  await limitOrThrow(admin, `ship:${clientIp(req)}`, 60, 600);
  const body = await readJson(req);
  const fn = actions[body?.action];
  if (!fn) throw new HttpError(400, 'Unknown action');
  if (body.service && !SERVICES[body.service]) throw new HttpError(400, 'Unknown service');
  send(res, 200, await fn(req, admin, body));
});
