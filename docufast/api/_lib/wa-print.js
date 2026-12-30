// Printing on WhatsApp: talks to the DocuFast print system (print.docufastindia.com).
// The print system counts the pages, sets the price, takes the payment and sends the order to the
// shop's printer, exactly like a website order. We only pass on the file and the customer's choices.
// We prove who we are with Vercel's own sign-in token (OIDC); no shared secret exists.
import crypto from 'node:crypto';
import { put } from '@vercel/blob/client';
import { appToken } from './appToken.js';

export const PRINT_BASE = (process.env.PRINT_BASE || 'https://print.docufastindia.com').replace(/\/$/, '');
export const PRINT_MAX_BYTES = 20 * 1024 * 1024;
export const PRINT_TYPES = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
};

// Swappable in the offline tests only.
export const hooks = {
  put,
  oidc: () => appToken(),
};
const oidc = () => hooks.oidc();

async function call(body, fetchImpl = fetch) {
  const r = await fetchImpl(`${PRINT_BASE}/api/app/whatsapp-print`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await oidc()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || `Print system error ${r.status}`); e.status = r.status; e.userFacing = r.status < 500 && !!j.error; e.code = j.code || null; throw e; }
  return j;
}

const nearbyQuery = (from) => from && from.lat != null && Number.isFinite(Number(from.lat)) && Number.isFinite(Number(from.lng)) ? `?lat=${Number(from.lat)}&lng=${Number(from.lng)}`
  : from && from.city ? `?city=${encodeURIComponent(from.city)}` : '';

/** Shops that can print right now (open, printer online), only in the customer's area.
 *  from = { lat, lng } (nearest first, with km) or { city } (that city's shops) or null (every city: for "can any shop do X").
 *  The array also carries .area from the server ({ mode, city, note }), e.g. "No DocuFast shop near you yet…". */
export async function printableShops(from, fetchImpl = fetch) {
  if (typeof from === 'function') { fetchImpl = from; from = null; }
  const r = await fetchImpl(`${PRINT_BASE}/api/nearby${nearbyQuery(from)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Could not load shops');
  // Shops that print now, then shops that are closed or busy but take the order and print it when they open.
  const list = (j.shops || []).filter((s) => s.canPrint || s.takesOrders);
  list.area = j.area || null;
  return list;
}

/** Cities that have DocuFast shops: [{ id, name }] (the bot asks the customer to pick one when there is no location). */
export const DEFAULT_CITIES = [{ id: 'mahabubnagar', name: 'Mahabubnagar' }, { id: 'hyderabad', name: 'Hyderabad' }];
export async function shopCities(fetchImpl = fetch) {
  try {
    const r = await fetchImpl(`${PRINT_BASE}/api/nearby`);
    const j = await r.json().catch(() => ({}));
    return r.ok && Array.isArray(j.cities) && j.cities.length ? j.cities.map((c) => ({ id: c.id, name: c.name })) : DEFAULT_CITIES;
  } catch { return DEFAULT_CITIES; }
}

/** Puts the customer's file into the print system's private store. Returns its URL. */
export async function uploadPrintFile(buffer, filename, mime, fetchImpl) {
  const up = await call({ action: 'upload', filename }, fetchImpl);
  // The print system on R2 gives a signed upload link; on Vercel Blob a client token.
  if (up.putUrl) {
    const r = await (fetchImpl || fetch)(up.putUrl, { method: 'PUT', body: buffer, headers: { 'Content-Type': mime || 'application/octet-stream' } });
    if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
    return up.url;
  }
  const blob = await hooks.put(up.pathname, buffer, { access: 'private', token: up.token, contentType: mime });
  return blob.url;
}

/** Creates the order. Returns { code, amount (paise), pages, copies, payUrl }.
 *  o.payMode = 'counter' asks for pay at the counter (answer has counter: true, or counterError when the shop said no);
 *  o.delivery = { name, phone, address, lat, lng } books doorstep delivery (answer has deliveryFee in paise). */
export const createPrintOrder = (o, fetchImpl) => call({ action: 'create', ...o }, fetchImpl);

/** The customer's 1-5 star rating of their print order (only for an order placed with their own reference). */
export const ratePrintOrder = (code, appRef, rating, fetchImpl) => call({ action: 'rate', code, appRef, rating }, fetchImpl);

/** Doorstep delivery fee from a shop to the customer's shared location: { km, fee (paise) } or throws with the reason. */
export async function deliveryQuote(shopSlug, { lat, lng }, fetchImpl = fetch) {
  const r = await fetchImpl(`${PRINT_BASE}/api/delivery-quote`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shopSlug, lat, lng }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Delivery is not available right now.'); e.userFacing = r.status < 500 && !!j.error; throw e; }
  return { km: j.km, fee: j.fee };
}

/** The private reference this WhatsApp number's print orders carry (made once, kept). */
export async function printRefFor(admin, phone) {
  const { data } = await admin.from('wa_print_refs').select('ref').eq('phone', phone).order('created_at').limit(1).maybeSingle();
  if (data?.ref) return data.ref;
  const ref = crypto.randomBytes(24).toString('hex');
  const { error } = await admin.from('wa_print_refs').insert({ ref, phone });
  if (error) throw error;
  return ref;
}

/** One WhatsApp number's print orders (newest first), for the bot's "My orders".
 *  The array also carries .scans: their "Scan at the shop" scans (code, status scan_*, pages, shop). */
export async function listPrintsForPhone(admin, phone, fetchImpl) {
  const { data: refs, error } = await admin.from('wa_print_refs').select('ref').eq('phone', String(phone));
  if (error) throw error;
  if (!refs?.length) return Object.assign([], { scans: [] });
  const { orders, scans } = await call({ action: 'list', refs: refs.map((r) => r.ref) }, fetchImpl);
  return Object.assign(orders || [], { scans: scans || [] });
}

/** "Scan at the shop" from the chat: a scan at that shop for this customer -> { code, price, shop, watchUrl }. */
export const startScanAt = (shopSlug, appRef, fetchImpl) => call({ action: 'scan', shopSlug, appRef }, fetchImpl);

/** Price per page for the shop list (paise -> "₹2"). */
export const perPage = (paise) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Admin: every print order placed on WhatsApp or Instagram, newest first, with the customer's number. */
export async function listWhatsAppPrints(admin, fetchImpl) {
  const { data: refs, error } = await admin.from('wa_print_refs').select('ref, phone');
  if (error) throw error;
  if (!refs?.length) return [];
  const phoneOf = Object.fromEntries(refs.map((r) => [r.ref, r.phone]));
  const { data: names } = await admin.from('wa_sessions').select('phone, name').in('phone', [...new Set(refs.map((r) => r.phone))]);
  const nameOf = Object.fromEntries((names || []).map((n) => [n.phone, n.name]));
  const { orders } = await call({ action: 'list', refs: refs.map((r) => r.ref) }, fetchImpl);
  // Instagram customers are kept as "ig:<id>": no phone number to show.
  return (orders || []).map(({ ref, ...o }) => {
    const key = phoneOf[ref] || null;
    const ig = String(key || '').startsWith('ig:');
    return { ...o, phone: ig ? null : key, channel: ig ? 'instagram' : 'whatsapp', name: nameOf[key] || null };
  });
}

// Feedback from the bot ("feedback"): saved with the apps' feedback on the print system; the owner reads it there.
export async function sendFeedback({ message, name = null, contact = null, via = 'whatsapp' }, fetchImpl = fetch) {
  try {
    const r = await fetchImpl(`${PRINT_BASE}/api/feedback`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'whatsapp', message: String(message).slice(0, 2000), name, contact, appVersion: via === 'instagram' ? 'instagram bot' : 'whatsapp bot' }),
    });
    return r.ok;
  } catch (e) { console.error('[wa-print] feedback', e?.message); return false; }
}
