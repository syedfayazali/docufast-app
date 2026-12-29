// WhatsApp Cloud API (Meta's official WhatsApp Business Platform) – small helpers.
// Settings (Vercel environment variables, added by the owner – never stored in code):
//   WHATSAPP_TOKEN            permanent System User access token
//   WHATSAPP_PHONE_NUMBER_ID  the bot number's Phone Number ID (from WhatsApp Manager / API Setup)
//   WHATSAPP_APP_SECRET       the Meta app's App Secret (to check that webhooks really come from Meta)
//   WHATSAPP_VERIFY_TOKEN     any long random text you choose; typed again in the Meta webhook setup
//   WHATSAPP_STATUS_TEMPLATE  (optional) name of the approved "order update" template, default "order_update"
import crypto from 'node:crypto';

import { guardedFetch } from './breaker.js';
const GRAPH = 'https://graph.facebook.com/v21.0';

export const waConfigured = () =>
  Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_APP_SECRET);

/** True only if the body was signed by Meta with our App Secret. */
export function verifyMetaSignature(rawBody, header, secret = String(process.env.WHATSAPP_APP_SECRET || '').trim()) {
  if (!secret || !header || !String(header).startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody || '').digest('hex');
  const got = String(header).slice(7);
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got, 'hex'), Buffer.from(expected, 'hex'));
}

export async function graph(path, init = {}, fetchImpl = (u, i) => guardedFetch('WhatsApp', u, i)) {
  const r = await fetchImpl(`${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await r.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!r.ok) {
    const msg = body?.error?.message || `WhatsApp API error ${r.status}`;
    const err = new Error(msg); err.status = r.status; err.body = body;
    throw err;
  }
  return body;
}

const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/** Send any message object to one WhatsApp number (digits with country code, e.g. 919876543210). */
export function sendMessage(to, message, fetchImpl) {
  return graph(`/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...message }),
  }, fetchImpl);
}

export const text = (body) => ({ type: 'text', text: { body: cut(body, 4096), preview_url: false } });

/** Up to 3 reply buttons. buttons: [{ id, title }] (title max 20 characters). */
export const buttons = (body, list, header) => ({
  type: 'interactive',
  interactive: {
    type: 'button',
    ...(header ? { header: { type: 'text', text: cut(header, 60) } } : {}),
    body: { text: cut(body, 1024) },
    action: { buttons: list.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: cut(b.id, 256), title: cut(b.title, 20) } })) },
  },
});

/** A list menu (max 10 rows in total). rows: [{ id, title, description }]. */
export const listMenu = (body, buttonLabel, rows, sectionTitle = 'DocuFast') => ({
  type: 'interactive',
  interactive: {
    type: 'list',
    body: { text: cut(body, 1024) },
    action: {
      button: cut(buttonLabel, 20),
      sections: [{
        title: cut(sectionTitle, 24),
        rows: rows.slice(0, 10).map((r) => ({
          id: cut(r.id, 200), title: cut(r.title, 24), ...(r.description ? { description: cut(r.description, 72) } : {}),
        })),
      }],
    },
  },
});

/** A message with one link button (e.g. "Pay ₹500"). */
export const linkButton = (body, label, url) => ({
  type: 'interactive',
  interactive: { type: 'cta_url', body: { text: cut(body, 1024) }, action: { name: 'cta_url', parameters: { display_text: cut(label, 20), url } } },
});

/** An approved template (needed for messages we start, like status updates). params fill {{1}}, {{2}}… in the body. */
export const template = (name, lang, params = []) => ({
  type: 'template',
  template: {
    name, language: { code: lang },
    ...(params.length ? { components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: cut(p, 200) })) }] } : {}),
  },
});

/** Download a photo/PDF the customer sent. Returns { buffer, mime }. */
export async function downloadMedia(mediaId, fetchImpl = fetch) {
  const meta = await graph(`/${encodeURIComponent(mediaId)}`, {}, fetchImpl);
  const r = await fetchImpl(meta.url, { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` } });
  if (!r.ok) throw new Error(`Could not download the file (${r.status})`);
  return { buffer: Buffer.from(await r.arrayBuffer()), mime: meta.mime_type || r.headers.get('content-type') || 'application/octet-stream' };
}

/** Mark the customer's message as read (blue ticks). Best effort. */
/** Uploads a picture (PNG/JPEG Buffer) to WhatsApp and returns its media id, to send it by id. */
export async function uploadMedia(buffer, mime = 'image/png', filename = 'receipt.png', fetchImpl = fetch) {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mime);
  form.append('file', new Blob([buffer], { type: mime }), filename);
  const r = await fetchImpl(`${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/media`, {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` }, body: form,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) { const e = new Error(j?.error?.message || `WhatsApp media upload ${r.status}`); e.status = r.status; throw e; }
  return j.id;
}

export function markRead(messageId, fetchImpl) {
  return graph(`/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: messageId }),
  }, fetchImpl).catch(() => {});
}
