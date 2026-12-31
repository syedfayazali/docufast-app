// Instagram DMs (Meta's "Instagram API with Instagram Login") – small helpers.
// The DocuFast bot itself lives in wa-bot.js and speaks WhatsApp's message format. This file turns those
// WhatsApp-style messages into Instagram ones (and incoming Instagram messages into WhatsApp-style ones),
// so one bot answers both. Instagram customers are kept as "ig:<Instagram-scoped id>" wherever WhatsApp
// keeps a phone number (wa_sessions.phone, wa_print_refs.phone).
//
// Meta now sets up new apps with "API setup with Unified login" (a Facebook-style system-user token used on
// graph.facebook.com, webhooks signed with the Meta app's own secret). Older apps used "Instagram login"
// (graph.instagram.com, the Instagram app secret). Both work: the host is found on the first call.
//
// Settings (Vercel environment variables, added by the owner – never stored in code):
//   INSTAGRAM_TOKEN         access token of the DocuFast India professional account (from the Meta app dashboard)
//   INSTAGRAM_ACCOUNT_ID    that account's Instagram ID (IG_ID)
//   INSTAGRAM_APP_SECRET    (optional) the secret Meta signs Instagram webhooks with. Unified login: the Meta app
//                           secret, which is already in WHATSAPP_APP_SECRET when it is the same app (the default).
//   INSTAGRAM_VERIFY_TOKEN  any long random text you choose; typed again in the Meta webhook setup
//   INSTAGRAM_API_HOST      (optional) graph.facebook.com or graph.instagram.com; found automatically when missing
//   INSTAGRAM_API_VERSION   (optional) Graph API version, default v24.0
//   WHATSAPP_BOT_NUMBER     (optional) the WhatsApp bot number for "Get updates on WhatsApp", e.g. 918374026022.
//                           When missing, it is read once from WhatsApp (WHATSAPP_PHONE_NUMBER_ID).
import crypto from 'node:crypto';
import { verifyMetaSignature } from './whatsapp.js';

const HOSTS = ['graph.facebook.com', 'graph.instagram.com'];
let foundHost = null;   // the host that accepted our token (per server instance)
const version = () => process.env.INSTAGRAM_API_VERSION || 'v24.0';
const appSecret = () => String(process.env.INSTAGRAM_APP_SECRET || process.env.WHATSAPP_APP_SECRET || '').trim();
export const IG_PREFIX = 'ig:';
/** DocuFast India's own Instagram profile (the follow step's button opens it). */
export const IG_PROFILE_URL = 'https://www.instagram.com/docufast.india/';
export const isIg = (key) => String(key || '').startsWith(IG_PREFIX);
export const igKey = (igsid) => `${IG_PREFIX}${igsid}`;
export const igId = (key) => String(key || '').slice(IG_PREFIX.length);

export const igConfigured = () =>
  Boolean(process.env.INSTAGRAM_TOKEN && process.env.INSTAGRAM_ACCOUNT_ID && appSecret());

/** True only if the webhook body was signed by Meta with our Instagram app secret. */
export const verifyIgSignature = (rawBody, header) => verifyMetaSignature(rawBody, header, appSecret());

/** One Graph API call with the Instagram token. Tries graph.facebook.com, then graph.instagram.com, if the
 *  token is refused as invalid (code 190), and remembers the host that worked. */
async function graph(path, init = {}, fetchImpl = fetch) {
  const set = String(process.env.INSTAGRAM_API_HOST || '').trim();
  const hosts = set ? [set] : foundHost ? [foundHost] : HOSTS;
  let err = null;
  for (const host of hosts) {
    try {
      const body = await graphOn(host, path, init, fetchImpl);
      if (!set) foundHost = host;
      return body;
    } catch (e) {
      err = e;
      if (e.code !== 190) throw e;   // only a refused token means "wrong host"
    }
  }
  throw err;
}

async function graphOn(host, path, init, fetchImpl) {
  const r = await fetchImpl(`https://${host}/${version()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.INSTAGRAM_TOKEN}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await r.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!r.ok) {
    const e = body?.error || {};
    // 2534037: Meta's own "Business AI" has the conversation; switch it off for Instagram in Meta Business Suite.
    const hint = e.error_subcode === 2534037 ? ' (Meta Business AI is handling this chat; turn it off for Instagram)' : '';
    const err = new Error((e.message || `Instagram API error ${r.status}`) + hint);
    err.status = r.status; err.body = body; err.code = e.code; err.subcode = e.error_subcode;
    throw err;
  }
  return body;
}

// ---------- WhatsApp-style message -> Instagram message(s) ----------
const MAX_TEXT = 1000;            // Instagram text limit is 1000 bytes
const MAX_QR = 13, QR_TITLE = 20; // quick replies
const bytes = (s) => Buffer.byteLength(s, 'utf8');

/** WhatsApp formatting (*bold*, _italic_) means nothing on Instagram: drop the marks, keep the words. */
export const plain = (s) => String(s ?? '')
  .replace(/\*([^*\n]+)\*/g, '$1')
  .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:])/gm, '$1$2');

/** Splits text into Instagram-sized pieces, at line breaks where possible. */
export function splitText(s, max = MAX_TEXT) {
  const out = [];
  let cur = '';
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (const line of String(s).split('\n')) {
    const next = cur ? `${cur}\n${line}` : line;
    if (bytes(next) <= max) { cur = next; continue; }
    push();
    if (bytes(line) <= max) { cur = line; continue; }
    // One very long line: cut it by characters.
    let piece = '';
    for (const ch of line) {
      if (bytes(piece + ch) > max) { out.push(piece); piece = ''; }
      piece += ch;
    }
    cur = piece;
  }
  push();
  return out.length ? out : [''];
}

const shortTitle = (t) => {
  const s = plain(t).trim();
  if (s.length <= QR_TITLE) return s;
  const cut = s.slice(0, QR_TITLE - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 8 ? cut.lastIndexOf(' ') : cut.length).trim()}…`;
};
/**
 * Button labels for one set of choices, each different from the others.
 * Long names drop a shared lead-in ("Passport – New (Normal)" → "New (Normal)") before being cut,
 * and two labels that would still look the same keep their endings instead ("…New (Tatkal)").
 */
export function distinctLabels(titles) {
  const full = titles.map((t) => plain(String(t ?? '')).trim());
  const labels = full.map((s) => {
    if (s.length <= QR_TITLE) return s;
    const m = /^.+?\s[–—-]\s(.+)$/.exec(s);
    return shortTitle(m ? m[1] : s);
  });
  const seen = (l) => labels.filter((x) => x === l).length > 1;
  const out = labels.map((l, i) => (seen(l) ? `…${full[i].slice(-(QR_TITLE - 1)).trim()}` : l));
  // Last resort: number any that still match.
  return out.map((l, i) => (out.filter((x) => x === l).length > 1 ? `${i + 1}. ${l}`.slice(0, QR_TITLE) : l));
}
const quickReplies = (opts) => {
  const list = opts.slice(0, MAX_QR);
  const labels = distinctLabels(list.map((o) => o.title));
  return list.map((o, i) => ({ content_type: 'text', title: labels[i], payload: String(o.id).slice(0, 1000) }));
};

/** Text, then quick replies on the last piece. */
function textWithReplies(body, opts) {
  const parts = splitText(plain(body));
  const msgs = parts.map((t) => ({ text: t }));
  if (opts?.length) msgs[msgs.length - 1].quick_replies = quickReplies(opts);
  return msgs;
}

/** Turns one WhatsApp message object (from whatsapp.js text/buttons/listMenu/linkButton) into Instagram messages. */
export function toInstagram(m) {
  if (!m || typeof m !== 'object') return [];
  if (m.type === 'text') return textWithReplies(m.text?.body || '');
  if (m.type === 'interactive') {
    const i = m.interactive || {};
    const body = [i.header?.text, i.body?.text].filter(Boolean).join('\n\n');
    if (i.type === 'button') {
      return textWithReplies(body, (i.action?.buttons || []).map((b) => ({ id: b.reply?.id, title: b.reply?.title })));
    }
    if (i.type === 'list') {
      // WhatsApp cuts row titles at 24 characters and then puts the full name in the description.
      // Instagram has no description, so use the full name for the button and the line in the message.
      const rows = (i.action?.sections || []).flatMap((s) => s.rows || []).map((r) => {
        const t = plain(r.title || ''), d = plain(r.description || '');
        const cut = t.endsWith('…') && d.startsWith(t.slice(0, -1).trim());
        return { id: r.id, title: cut ? d : t, description: cut ? '' : d };
      });
      // Quick replies have no room for a description, so the useful ones go in the message.
      const notes = rows.filter((r) => !/^(menu|cancel)$/.test(r.id) && (r.description ? r.description !== r.title : r.title.length > QR_TITLE))
        .map((r) => (r.description ? `• ${r.title}: ${r.description}` : `• ${r.title}`));
      return textWithReplies(notes.length ? `${body}\n\n${notes.join('\n')}` : body, rows);
    }
    if (i.type === 'cta_url') {
      const p = i.action?.parameters || {};
      const label = plain(p.display_text || 'Open');
      return [
        ...splitText(plain(body)).map((t) => ({ text: t })),
        { attachment: { type: 'template', payload: { template_type: 'generic', elements: [{
          title: label.slice(0, 80), subtitle: 'DocuFast India',
          buttons: [{ type: 'web_url', url: p.url, title: label.slice(0, 20) }],
        }] } } },
      ];
    }
  }
  // Instagram only: the follow step. A card with a Follow button (opens our profile), then the question with its taps.
  if (m.type === 'ig_follow') {
    return [
      { attachment: { type: 'template', payload: { template_type: 'generic', elements: [{
        title: 'DocuFast India', subtitle: '@docufast.india · Documents and printing',
        buttons: [{ type: 'web_url', url: IG_PROFILE_URL, title: 'Follow on Instagram' }],
      }] } } },
      ...textWithReplies(m.body || '', m.chips || []),
    ];
  }
  // WhatsApp templates (status updates) have no Instagram version: the caller falls back to WhatsApp.
  const err = new Error(`Cannot send a WhatsApp "${m.type}" message on Instagram`);
  err.unsupported = true;
  throw err;
}

/** Sends a WhatsApp-style message to an Instagram customer ("ig:<id>" or the bare id). */
export async function sendInstagram(to, m, fetchImpl) {
  const recipient = { id: isIg(to) ? igId(to) : String(to) };
  let last = null;
  for (const message of toInstagram(m)) {
    last = await graph(`/${process.env.INSTAGRAM_ACCOUNT_ID}/messages`, { method: 'POST', body: JSON.stringify({ recipient, message }) }, fetchImpl);
  }
  return last;
}

// ---------- incoming Instagram message -> WhatsApp-style message(s) ----------
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

/** Downloads a photo/file the customer sent (Instagram gives a short-lived CDN link). Returns { buffer, mime }. */
export async function downloadIgMedia(url, fetchImpl = fetch) {
  if (!/^https:\/\//.test(String(url))) throw new Error('Not an Instagram media link');
  const r = await fetchImpl(url);
  if (!r.ok) throw new Error(`Could not download the file (${r.status})`);
  const buffer = Buffer.from(await r.arrayBuffer());
  let mime = String(r.headers.get('content-type') || '').split(';')[0].trim();
  if (!mime || mime === 'application/octet-stream' || mime === 'binary/octet-stream') {
    const ext = (new URL(url).pathname.split('.').pop() || '').toLowerCase();
    mime = MIME[ext] || (buffer.subarray(0, 4).toString() === '%PDF' ? 'application/pdf' : 'application/octet-stream');
  }
  return { buffer, mime };
}

/**
 * One Instagram webhook "messaging" event -> zero or more WhatsApp-style messages for handleIncoming().
 * Taps on quick replies / menu buttons become button replies; photos become images (looked up first,
 * so the bot knows their real type and size); everything we can't use becomes an "unsupported" message.
 */
export async function fromInstagram(ev, fetchImpl) {
  const from = igKey(ev?.sender?.id);
  const base = { from, id: ev?.message?.mid || ev?.postback?.mid || `${ev?.sender?.id}-${ev?.timestamp}` };
  if (ev?.postback?.payload) return [{ ...base, type: 'interactive', interactive: { button_reply: { id: ev.postback.payload } } }];
  const msg = ev?.message;
  if (!msg || msg.is_echo || msg.is_deleted) return [];
  if (msg.quick_reply?.payload) return [{ ...base, type: 'interactive', interactive: { button_reply: { id: msg.quick_reply.payload } } }];
  const atts = Array.isArray(msg.attachments) ? msg.attachments : msg.attachments ? [msg.attachments] : [];
  if (!atts.length) return msg.text ? [{ ...base, type: 'text', text: { body: msg.text } }] : [];
  const out = [];
  for (const [n, a] of atts.entries()) {
    const id = `${base.id}#${n}`;
    const url = a?.payload?.url;
    if (!url || !['image', 'file'].includes(a.type) || msg.is_unsupported) { out.push({ ...base, id, type: 'unsupported' }); continue; }
    try {
      const { buffer, mime } = await downloadIgMedia(url, fetchImpl);
      const ext = Object.entries(MIME).find(([, v]) => v === mime)?.[0] || 'bin';
      const media = { id: url, mime_type: mime, file_size: buffer.length, ...(a.type === 'file' ? { filename: `document.${ext}` } : {}) };
      out.push(mime.startsWith('image/') ? { ...base, id, type: 'image', image: media } : { ...base, id, type: 'document', document: media });
    } catch (e) {
      console.error('[instagram] media', e?.message);
      out.push({ ...base, id, type: 'unsupported' });
    }
  }
  if (msg.text) out.unshift({ ...base, type: 'text', text: { body: msg.text } });
  return out;
}

/** The customer's Instagram name or username, for the team (best effort). */
export async function igProfileName(key, fetchImpl) {
  try {
    const p = await graph(`/${encodeURIComponent(igId(key))}?fields=name,username`, {}, fetchImpl);
    return p.name || (p.username ? `@${p.username}` : '');
  } catch { return ''; }
}

/**
 * Does this customer follow @docufast.india? true / false, or null when Meta doesn't say (an error, a missing
 * permission, a customer who blocked us). Meta answers only after the customer has messaged us.
 */
export async function igFollows(key, fetchImpl) {
  try {
    const p = await graph(`/${encodeURIComponent(igId(key))}?fields=is_user_follow_business`, {}, fetchImpl);
    return typeof p?.is_user_follow_business === 'boolean' ? p.is_user_follow_business : null;
  } catch (e) {
    console.warn('[instagram] follow check', e?.code || '', String(e?.message || '').slice(0, 160));
    return null;
  }
}

// ---------- set once by the owner from the admin ----------
/** Tells Meta to send this account's DMs to our webhook (Unified login needs this per account). */
export function subscribeInstagramApp(fetchImpl) {
  return graph(`/${process.env.INSTAGRAM_ACCOUNT_ID}/subscribed_apps?subscribed_fields=messages,messaging_postbacks`, { method: 'POST' }, fetchImpl);
}

/** The chat's 4 starter questions and its fixed menu. */
export function setInstagramProfile(fetchImpl) {
  return graph(`/${process.env.INSTAGRAM_ACCOUNT_ID}/messenger_profile`, {
    method: 'POST',
    body: JSON.stringify({
      platform: 'instagram',
      ice_breakers: [{ call_to_actions: [
        { question: 'Show me your services and prices', payload: 'menu' },
        { question: 'I want to print a photo', payload: 'print_help' },
        { question: 'Where is my order?', payload: 'orders' },
        { question: 'I want to talk to your team', payload: 'team' },
      ] }],
      persistent_menu: [{ locale: 'default', call_to_actions: [
        { type: 'postback', title: 'Menu', payload: 'menu' },
        { type: 'postback', title: 'My orders', payload: 'orders' },
        { type: 'postback', title: 'Print a photo', payload: 'print_help' },
        { type: 'postback', title: 'Talk to our team', payload: 'team' },
        { type: 'web_url', title: 'Open the DocuFast app', url: 'https://app.docufastindia.com' },
      ] }],
    }),
  }, fetchImpl);
}

// ---------- linking an Instagram customer to their WhatsApp number ----------
/** A fresh 6-digit code for "LINK 123456", valid 2 days. */
export const newLinkCode = () => String(crypto.randomInt(100000, 1000000));
export const LINK_TTL_MS = 2 * 24 * 3600 * 1000;
export const LINK_WORDS = /^\s*link\s*[-:#]?\s*(\d{6})\s*$/i;

let botNumber = null;
/** The WhatsApp bot number (digits with country code), for the wa.me link. */
export async function whatsappBotNumber(fetchImpl = fetch) {
  const set = String(process.env.WHATSAPP_BOT_NUMBER || '').replace(/\D/g, '');
  if (set) return set;
  if (botNumber) return botNumber;
  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) return null;
  try {
    const r = await fetchImpl(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}?fields=display_phone_number`,
      { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` } });
    const j = await r.json().catch(() => ({}));
    botNumber = String(j.display_phone_number || '').replace(/\D/g, '') || null;
  } catch { botNumber = null; }
  return botNumber;
}

/** The WhatsApp number an Instagram customer linked (digits), or null. */
export async function igLinkedPhone(admin, key) {
  const { data } = await admin.from('ig_links').select('phone').eq('ig', igId(key)).maybeSingle();
  return data?.phone || null;
}
