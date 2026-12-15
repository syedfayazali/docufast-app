// /api/instagram – webhook for DocuFast India's Instagram DMs (Meta "Instagram API with Instagram Login").
// The same assistant as WhatsApp answers here (wa-bot.js); instagram.js translates between the two.
//   GET  : Meta checks the webhook once during setup (hub.verify_token must equal INSTAGRAM_VERIFY_TOKEN).
//   POST : incoming DMs, quick-reply taps and menu taps. Only accepted when signed with our Instagram app secret.
//   POST ?admin=profile : admin only – connects the account's DMs to this webhook, then sets the chat's
//                         4 starter questions and its fixed menu on Instagram.
// This is the 12th and last function the Vercel Hobby plan allows.
// Meta expects a quick 200 and resends on anything else, so errors are logged, never thrown back.
import { adminClient, readRawBody, send, requireUser, HttpError } from './_lib/core.js';
import { igConfigured, verifyIgSignature, fromInstagram, sendInstagram, downloadIgMedia, igProfileName, igKey, setInstagramProfile, subscribeInstagramApp } from './_lib/instagram.js';
import { handleIncoming } from './_lib/wa-bot.js';

export const config = { api: { bodyParser: false } };

export default async function instagramWebhook(req, res) {
  const params = new URL(req.url, 'https://x').searchParams;

  if (req.method === 'POST' && params.get('admin') === 'profile') {
    try {
      const admin = adminClient();
      const user = await requireUser(req, admin);
      const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
      if (!igConfigured()) throw new HttpError(503, 'Instagram is not set up yet');
      // Each part reports on its own, so one refusal doesn't hide whether the other worked.
      const out = {};
      try { out.subscribed = await subscribeInstagramApp(); } catch (e) { out.subscribeError = e.message; }
      try { out.menu = await setInstagramProfile(); } catch (e) { out.menuError = e.message; }
      // Which part worked, so a silent bot can be traced. Graph error text only, never the token.
      console.log('[instagram] profile result', { subscribed: !out.subscribeError, subscribeError: out.subscribeError ? String(out.subscribeError).slice(0, 300) : null, menu: !out.menuError, menuError: out.menuError ? String(out.menuError).slice(0, 300) : null });
      return send(res, out.subscribeError && out.menuError ? 502 : 200, out);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error('[instagram] profile', e?.message);
      return send(res, 502, { error: 'Could not update the Instagram chat menu right now.' });
    }
  }

  if (req.method === 'GET') {
    const q = Object.fromEntries(params);
    const expected = String(process.env.INSTAGRAM_VERIFY_TOKEN || '').trim();
    const got = String(q['hub.verify_token'] || '').trim();
    const ok = q['hub.mode'] === 'subscribe' && expected.length > 0 && got === expected;
    // Lengths only, never the values.
    if (!ok) console.warn('[instagram] verify failed', { mode: q['hub.mode'] || null, hasSetting: expected.length > 0, settingLength: expected.length, sentLength: got.length });
    res.statusCode = ok ? 200 : 403;
    res.setHeader('Content-Type', 'text/plain');
    return res.end(ok ? String(q['hub.challenge'] || '') : 'Forbidden');
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!igConfigured()) {
    console.warn('[instagram] not set up', { token: !!process.env.INSTAGRAM_TOKEN, accountId: !!process.env.INSTAGRAM_ACCOUNT_ID, appSecret: !!(process.env.INSTAGRAM_APP_SECRET || process.env.WHATSAPP_APP_SECRET) });
    return send(res, 503, { error: 'Instagram is not set up yet' });
  }

  const rawBody = await readRawBody(req);
  if (!verifyIgSignature(rawBody, req.headers['x-hub-signature-256'])) {
    console.warn('[instagram] bad signature', { hasHeader: !!req.headers['x-hub-signature-256'], bodyLength: (rawBody || '').length });
    return send(res, 401, { error: 'Invalid signature' });
  }
  let payload = {};
  try { payload = JSON.parse(rawBody || '{}'); } catch { return send(res, 200, { ignored: 'bad json' }); }
  // One line per webhook call: what arrived and whether it is for our account. Counts only, no message text or ids.
  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  const ours = String(process.env.INSTAGRAM_ACCOUNT_ID || '');
  console.log('[instagram] webhook', {
    object: payload.object || null,
    entries: entries.length,
    forOurAccount: entries.filter((e) => String(e?.id) === ours).length,
    otherIdLengths: entries.filter((e) => String(e?.id) !== ours).map((e) => String(e?.id || '').length),
    messaging: entries.reduce((n, e) => n + (Array.isArray(e?.messaging) ? e.messaging.length : 0), 0),
    changes: entries.reduce((n, e) => n + (Array.isArray(e?.changes) ? e.changes.length : 0), 0),
  });
  if (payload.object !== 'instagram') return send(res, 200, { ignored: payload.object || 'unknown' });

  await handleInstagramPayload(adminClient(), payload);
  send(res, 200, { ok: true });
}

/** Handles every DM in one webhook body. Exported for the offline tests. */
export async function handleInstagramPayload(admin, payload, deps = {}) {
  const { sendTo = sendInstagram, toMessages = fromInstagram, download = downloadIgMedia, profileName = igProfileName } = deps;
  const ours = String(process.env.INSTAGRAM_ACCOUNT_ID || '');
  for (const entry of payload.entry || []) {
    // Only messages sent to OUR account (one app could serve several).
    if (ours && String(entry.id) !== ours) continue;
    for (const ev of entry.messaging || []) {
      const sender = String(ev?.sender?.id || '');
      if (!sender || sender === String(entry.id) || ev?.message?.is_echo) continue;   // our own replies
      if (!ev.message && !ev.postback) continue;                                      // read receipts, reactions…
      const firstId = ev.message?.mid || ev.postback?.mid;
      if (firstId) {
        // Meta may deliver the same message twice; handle each message id once.
        const { error: dup } = await admin.from('wa_seen').insert({ message_id: `ig:${firstId}` });
        if (dup) continue;
      }
      try {
        const key = igKey(sender);
        let name = '';
        const { data: sess } = await admin.from('wa_sessions').select('name').eq('phone', key).maybeSingle();
        if (!sess?.name) name = await profileName(key);
        const msgs = await toMessages(ev);
        for (const [i, msg] of msgs.entries()) {
          const more = msgs.slice(i + 1).some((m) => m.type === 'image' || m.type === 'document');
          await handleIncoming(admin, msg, name, (m) => sendTo(key, m), { download, more });
        }
      } catch (e) {
        console.error('[instagram]', e?.message || e, e?.body ? JSON.stringify(e.body) : '');
      }
    }
  }
}
