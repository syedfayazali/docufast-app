// Booking an office visit or a phone call-back from the WhatsApp / Instagram bot.
// Same rules as the app's "Book appointment" page (src/lib/appointments.js) and the same table.
// The database checks the slot again (appointment_check_slot) before we save it.
const pad = (n) => String(n).padStart(2, '0');
const IST = '+05:30';

export const KINDS = { visit: 'Office visit', call: 'Phone callback' };

export function todayIST(now = Date.now()) {
  const d = new Date(now + 5.5 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
const dow = (ymd) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
const toMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export const slotInstant = (ymd, minutes) => new Date(`${ymd}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00${IST}`);

export const fmtTime = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
export const fmtDay = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
export const fmtFull = (d) => `${fmtDay(d)}, ${fmtTime(d)}`;

/** Free slots of one day: [{ minutes, at, label }]. counts: Map(ms -> booked). */
export function freeSlots(ymd, s, counts, now = Date.now()) {
  if (!s || !s.active) return [];
  if (!(s.open_days || []).includes(dow(ymd)) || (s.holidays || []).includes(ymd)) return [];
  const open = toMin(s.open_time), close = toMin(s.close_time);
  const ls = s.lunch_start ? toMin(s.lunch_start) : null, le = s.lunch_end ? toMin(s.lunch_end) : null;
  const earliest = now + Number(s.min_notice_hours || 0) * 3600 * 1000;
  const out = [];
  for (let t = open; t + s.slot_minutes <= close; t += s.slot_minutes) {
    if (ls !== null && le !== null && t < le && t + s.slot_minutes > ls) continue;
    const at = slotInstant(ymd, t);
    const booked = counts?.get(at.getTime()) || 0;
    if (at.getTime() >= earliest && booked < s.capacity) out.push({ minutes: t, at, label: fmtTime(at) });
  }
  return out;
}

export async function loadSettings(admin) {
  const { data } = await admin.from('appointment_settings').select('*').eq('id', 'main').maybeSingle();
  return data || null;
}

/** Days (up to `max`) that still have a free slot, each with its free slots. */
export async function openDays(admin, s, max = 9, now = Date.now()) {
  if (!s?.active) return [];
  const first = todayIST(now);
  const last = addDays(first, s.advance_days || 14);
  const { data } = await admin.rpc('appointment_slot_counts', { p_from: new Date(now).toISOString(), p_to: slotInstant(addDays(last, 1), 0).toISOString() });
  const counts = new Map((data || []).map((r) => [new Date(r.slot_start).getTime(), Number(r.booked)]));
  const days = [];
  for (let i = 0; i <= (s.advance_days || 14) && days.length < max; i++) {
    const ymd = addDays(first, i);
    const slots = freeSlots(ymd, s, counts, now);
    if (slots.length) days.push({ ymd, label: fmtDay(slotInstant(ymd, 12 * 60)), slots });
  }
  return days;
}

/** Saves the booking. Throws an Error with a customer-friendly message when the slot can't be had. */
export async function book(admin, { kind, ymd, minutes, name, mobile, channel }) {
  const s = await loadSettings(admin);
  if (!s?.active) throw Object.assign(new Error('Booking is closed right now. Please tap Talk to us and our team will help.'), { userFacing: true });
  const start = slotInstant(ymd, Number(minutes));
  // The same checks the app's bookings go through (closed days, lunch, notice, slot full).
  const { error: chk } = await admin.rpc('appointment_check_slot', { p_start: start.toISOString(), p_exclude: null });
  if (chk) throw Object.assign(new Error(chk.message || 'That time is not free any more. Please pick another.'), { userFacing: true });
  // One person can hold only a few upcoming bookings (same limit as the app).
  const { count } = await admin.from('appointments').select('id', { count: 'exact', head: true })
    .ilike('customer_mobile', `%${mobile}`).eq('status', 'Booked').gt('slot_start', new Date().toISOString());
  const maxActive = s.max_active_per_customer || 3;
  if ((count || 0) >= maxActive) throw Object.assign(new Error(`You already have ${maxActive} upcoming bookings. Please wait until one is done, or tap Talk to us.`), { userFacing: true });
  const { data, error } = await admin.from('appointments').insert({
    kind: KINDS[kind] || KINDS.visit, customer_name: name, customer_mobile: mobile, slot_start: start.toISOString(),
    purpose: `Booked on ${channel === 'instagram' ? 'Instagram' : 'WhatsApp'}`, status: 'Booked',
  }).select().single();
  if (error) throw error;
  return { appt: data, settings: s };
}

/** Upcoming bookings for a mobile number (for "My orders"). */
export async function upcomingFor(admin, mobile) {
  if (!/^\d{10}$/.test(String(mobile || ''))) return [];
  const { data, error } = await admin.from('appointments').select('reference, kind, slot_start, status, created_date')
    .ilike('customer_mobile', `%${mobile}`).eq('status', 'Booked').gt('slot_start', new Date().toISOString())
    .order('slot_start').limit(3);
  if (error) throw error;
  return data || [];
}
