// /api/whatsapp – webhook for the DocuFast WhatsApp assistant (Meta WhatsApp Cloud API).
//   GET  : Meta checks the webhook once during setup (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN).
//   POST : incoming customer messages. Only accepted when signed with our Meta App Secret.
//   GET ?admin=prints : admin only – print orders customers placed on WhatsApp (Admin › WhatsApp prints).
//                       Lives here because the Vercel Hobby plan allows 12 functions.
// Meta expects a quick 200; we answer each message before replying, and never throw back to Meta
// (a non-200 makes Meta resend the same message again and again).
import { adminClient, readRawBody, send, requireUser, HttpError } from './_lib/core.js';
import { verifyMetaSignature, waConfigured, markRead } from './_lib/whatsapp.js';
import { handleIncoming } from './_lib/wa-bot.js';
import { listWhatsAppPrints } from './_lib/wa-print.js';

export const config = { api: { bodyParser: false } };

export default async function whatsappWebhook(req, res) {
  if (req.method === 'GET' && new URL(req.url, 'https://x').searchParams.get('admin') === 'prints') {
    try {
      const admin = adminClient();
      const user = await requireUser(req, admin);
      const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
      res.setHeader('Cache-Control', 'no-store');
      return send(res, 200, { orders: await listWhatsAppPrints(admin) });
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error('[whatsapp] prints list', e?.message);
      return send(res, 502, { error: 'Could not load WhatsApp print orders right now.' });
    }
  }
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
      for (const msg of v.messages || []) {
        // Meta may deliver the same message twice; handle each message id once.
        const { error: dup } = await admin.from('wa_seen').insert({ message_id: msg.id });
        if (dup) continue;
        markRead(msg.id);
        try {
          await handleIncoming(admin, msg, names[msg.from]);
        } catch (e) {
          console.error('[whatsapp]', e?.message || e, e?.body ? JSON.stringify(e.body) : '');
        }
      }
    }
  }
  send(res, 200, { ok: true });
}
