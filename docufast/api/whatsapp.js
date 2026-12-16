// /api/whatsapp – webhook for the DocuFast WhatsApp assistant (Meta WhatsApp Cloud API).
//   GET  : Meta checks the webhook once during setup (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN).
//   POST : incoming customer messages. Only accepted when signed with our Meta App Secret.
//   GET ?admin=prints : admin only – print orders customers placed on WhatsApp (Admin › WhatsApp prints).
//   GET ?admin=chats / ?admin=chat&phone=…  : admin only – the chat log (Admin › WhatsApp chats).
//   POST ?admin=send {phone,text} : admin only – the team replies from the bot number (bot goes quiet 2 h).
//   POST ?admin=bot {phone,on}    : admin only – hand the chat back to the bot (on: true) or pause it.
//                       These live here because the Vercel Hobby plan allows 12 functions.
// Meta expects a quick 200; we answer each message before replying, and never throw back to Meta
// (a non-200 makes Meta resend the same message again and again).
import { adminClient, readRawBody, send, requireUser, HttpError } from './_lib/core.js';
import { verifyMetaSignature, waConfigured, markRead, sendMessage, text } from './_lib/whatsapp.js';
import { listChats, getChat, teamSend, setPause, PAUSE_MS } from './_lib/wa-inbox.js';
import { handleIncoming } from './_lib/wa-bot.js';
import { rememberWaba } from './_lib/wa-flow.js';
import { listWhatsAppPrints } from './_lib/wa-print.js';

export const config = { api: { bodyParser: false } };

async function requireAdmin(req, admin) {
  const user = await requireUser(req, admin);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
  return user;
}
const validPhone = (p) => /^\d{10,15}$/.test(String(p || ''));

/** Admin screens (orders list and team chat). Returns true when it answered. */
async function adminRoute(req, res, what) {
  const admin = adminClient();
  try {
    await requireAdmin(req, admin);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && what === 'prints') return send(res, 200, { orders: await listWhatsAppPrints(admin) }), true;
    if (req.method === 'GET' && what === 'chats') return send(res, 200, { chats: await listChats(admin) }), true;
    if (req.method === 'GET' && what === 'chat') {
      const phone = new URL(req.url, 'https://x').searchParams.get('phone');
      if (!validPhone(phone)) throw new HttpError(400, 'Invalid number');
      return send(res, 200, await getChat(admin, phone)), true;
    }
    if (req.method === 'POST' && (what === 'send' || what === 'bot')) {
      let b = {};
      try { b = JSON.parse((await readRawBody(req)) || '{}'); } catch { throw new HttpError(400, 'Invalid JSON'); }
      if (!validPhone(b.phone)) throw new HttpError(400, 'Invalid number');
      if (what === 'send') {
        if (!waConfigured()) throw new HttpError(503, 'WhatsApp is not set up');
        try { return send(res, 200, await teamSend(admin, b.phone, b.text, { sendMessage, text })), true; } catch (e) {
          if (e?.status && e.status < 500 && !e.body) throw new HttpError(e.status, e.message);
          console.error('[whatsapp] team send', e?.status, e?.message, e?.body ? JSON.stringify(e.body) : '');
          throw new HttpError(502, e?.body?.error?.message ? `WhatsApp said: ${e.body.error.message}` : 'Could not send the message right now.');
        }
      }
      const until = b.on ? null : Date.now() + PAUSE_MS;
      await setPause(admin, b.phone, until);
      return send(res, 200, { ok: true, paused: !b.on, pausedUntil: until ? new Date(until).toISOString() : null }), true;
    }
    throw new HttpError(404, 'Not found');
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message }), true;
    console.error(`[whatsapp] admin ${what}`, e?.message);
    // The chat table may not be there yet (migration 020).
    const missing = /wa_messages|paused_until/.test(String(e?.message || ''));
    return send(res, 502, { error: missing ? 'The chat log is not set up yet (database update 020).' : what === 'prints' ? 'Could not load WhatsApp print orders right now.' : 'Could not load the chats right now.' }), true;
  }
}

export default async function whatsappWebhook(req, res) {
  const adminWhat = new URL(req.url, 'https://x').searchParams.get('admin');
  if (adminWhat) return adminRoute(req, res, adminWhat);
  if (req.method === 'GET') {
    // Read the query straight from the URL (dots in "hub.mode" must not be treated as nesting).
    const q = Object.fromEntries(new URL(req.url, 'https://x').searchParams);
    const expected = String(process.env.WHATSAPP_VERIFY_TOKEN || '').trim();
    const got = String(q['hub.verify_token'] || '').trim();
    const ok = q['hub.mode'] === 'subscribe' && expected.length > 0 && got === expected;
    // Lengths only, never the values: helps spot a missing setting or a pasted space.
    if (!ok) console.warn('[whatsapp] verify failed', { mode: q['hub.mode'] || null, hasSetting: expected.length > 0, settingLength: expected.length, sentLength: got.length });
    res.statusCode = ok ? 200 : 403;
    res.setHeader('Content-Type', 'text/plain');
    return res.end(ok ? String(q['hub.challenge'] || '') : 'Forbidden');
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!waConfigured()) {
    console.warn('[whatsapp] not set up', { token: !!process.env.WHATSAPP_TOKEN, phoneId: !!process.env.WHATSAPP_PHONE_NUMBER_ID, appSecret: !!process.env.WHATSAPP_APP_SECRET });
    return send(res, 503, { error: 'WhatsApp is not set up yet' });
  }

  const rawBody = await readRawBody(req);
  if (!verifyMetaSignature(rawBody, req.headers['x-hub-signature-256'])) {
    // Lengths only, never the values.
    console.warn('[whatsapp] bad signature', { hasHeader: !!req.headers['x-hub-signature-256'], secretLength: String(process.env.WHATSAPP_APP_SECRET || '').trim().length, bodyLength: (rawBody || '').length });
    return send(res, 401, { error: 'Invalid signature' });
  }
  console.log('[whatsapp] webhook received', { bytes: (rawBody || '').length });

  let payload = {};
  try { payload = JSON.parse(rawBody || '{}'); } catch { return send(res, 200, { ignored: 'bad json' }); }

  const admin = adminClient();
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      // Only messages sent to OUR number (a Meta app can serve several numbers).
      if (process.env.WHATSAPP_PHONE_NUMBER_ID && v.metadata?.phone_number_id !== process.env.WHATSAPP_PHONE_NUMBER_ID) continue;
      const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']));
      const list = v.messages || [];
      // The business account id (for the print options form the bot publishes there).
      if (list.length) await rememberWaba(admin, entry.id);
      for (const [i, msg] of list.entries()) {
        // Meta may deliver the same message twice; handle each message id once.
        const { error: dup } = await admin.from('wa_seen').insert({ message_id: msg.id });
        if (dup) continue;
        markRead(msg.id);
        // More photos/files from the same customer later in this delivery: answer once, after the last one.
        const more = list.slice(i + 1).some((m) => m.from === msg.from && (m.type === 'image' || m.type === 'document'));
        try {
          await handleIncoming(admin, msg, names[msg.from], undefined, { more });
        } catch (e) {
          console.error('[whatsapp]', e?.message || e, e?.body ? JSON.stringify(e.body) : '');
        }
      }
    }
  }
  send(res, 200, { ok: true });
}
