// POST /api/push-send  { type: 'status' | 'update' | 'translation', id }   (admin only)
//   broadcast: { title, body, url, audience: 'all' | 'user' | 'test', userId } -> the admin's own message
//   status: id = application id  -> tells the customer the application's CURRENT status
//   translation: id = translation id -> sends the finished PDF to the chat, or an app alert
//   update: id = update id       -> tells the customer about a new (non-private) update
// The browser only asks; the message is built here from what is really in the database.
import { adminClient, requireUser, handler, readJson, send, HttpError } from './_lib/core.js';
import { pushToUser, statusPush, translationPush, updatePush, payAskPush } from './_lib/push.js';
import { waConfigured } from './_lib/whatsapp.js';
import { sendStatusUpdate, statusUpdateOnInstagram, sendPayRequest } from './_lib/wa-bot.js';
import { igConfigured, sendInstagram } from './_lib/instagram.js';
import { deliverTranslation } from './_lib/wa-translation.js';
import { fits, todayIST, fmtDay } from './_lib/opportunities.js';

export default handler(['POST'], async (req, res) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  const body = readJson(req);
  const { type, id } = await body;

  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
  if (type === 'broadcast') return send(res, 200, await broadcast(admin, user, await body));
  if (type === 'opportunity') return send(res, 200, await notifyOpportunity(admin, user, id));
  if (!id || !['status', 'update', 'translation', 'payask'].includes(type)) throw new HttpError(400, 'Invalid request');

  // Check-first orders: the team checked the documents and now asks the customer to pay.
  if (type === 'payask') {
    const { data: app } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!app) throw new HttpError(404, 'Application not found');
    if (app.status !== 'Draft') return send(res, 200, { sent: 0, reason: 'not-awaiting-payment' });
    if (app.source === 'whatsapp' && waConfigured()) {
      try { await sendPayRequest(admin, app); } catch (e) { console.error('[wa-payask]', e?.message || e); }
    }
    if (app.source === 'instagram' && app.form_data?.instagram && igConfigured()) {
      try { await statusUpdateOnInstagram(admin, app); } catch (e) { console.error('[ig-payask]', e?.message || e); }
    }
    if (!app.created_by_id) return send(res, 200, { sent: 0, reason: 'no-app-account' });
    return send(res, 200, await pushToUser(admin, app.created_by_id, payAskPush(app)));
  }

  if (type === 'status') {
    const { data: app } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!app) throw new HttpError(404, 'Application not found');
    if (app.status === 'Draft') return send(res, 200, { sent: 0, reason: 'not-paid-yet' });
    // Orders placed on WhatsApp get the update on WhatsApp (approved template; best effort).
    if (app.source === 'whatsapp' && waConfigured()) {
      try { await sendStatusUpdate(app); } catch (e) { console.error('[wa-status]', e?.message || e); }
    }
    // Orders placed on Instagram: Instagram if Meta still allows it, else the WhatsApp they linked.
    if (app.source === 'instagram' && app.form_data?.instagram && igConfigured()) {
      try { await statusUpdateOnInstagram(admin, app); } catch (e) { console.error('[ig-status]', e?.message || e); }
    }
    if (!app.created_by_id) return send(res, 200, { sent: 0, reason: 'no-app-account' });
    return send(res, 200, await pushToUser(admin, app.created_by_id, statusPush(app)));
  }

  if (type === 'translation') {
    const { data: t } = await admin.from('translations').select('*').eq('id', id).eq('status', 'issued').maybeSingle();
    if (!t) throw new HttpError(404, 'Translation not found');
    const { data: app } = await admin.from('applications').select('*').eq('id', t.application_id).maybeSingle();
    if (!app) throw new HttpError(404, 'Application not found');
    if ((app.source === 'whatsapp' && waConfigured()) || (app.source === 'instagram' && igConfigured())) {
      try {
        return send(res, 200, await deliverTranslation(admin, app, t, { status: sendStatusUpdate, statusIg: statusUpdateOnInstagram, sendIg: sendInstagram }));
      } catch (e) { console.error('[translation]', e?.message || e); return send(res, 200, { sent: 0, reason: 'chat-failed' }); }
    }
    return send(res, 200, await pushToUser(admin, app.created_by_id, translationPush(app, t)));
  }

  const { data: u } = await admin.from('application_updates').select('*').eq('id', id).maybeSingle();
  if (!u) throw new HttpError(404, 'Update not found');
  if (u.is_private) return send(res, 200, { sent: 0, reason: 'private-note' });
  const { data: app } = await admin.from('applications').select('*').eq('id', u.application_id).maybeSingle();
  if (!app) throw new HttpError(404, 'Application not found');
  send(res, 200, await pushToUser(admin, app.created_by_id, updatePush(app, u)));
});

// ---------- admin's own messages: everyone, one customer, or a test to yourself ----------
const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
async function broadcast(admin, me, b) {
  const title = clean(b.title, 80);
  const text = clean(b.body, 200);
  const url = /^\/[\w\-/?=&%.]*$/.test(String(b.url || '')) ? String(b.url) : '/home';
  const audience = ['all', 'user', 'test'].includes(b.audience) ? b.audience : '';
  if (title.length < 2 || text.length < 2 || !audience) throw new HttpError(400, 'Write a title and a message.');

  let ids = [];
  if (audience === 'test') ids = [me.id];
  else if (audience === 'user') {
    if (!/^[0-9a-f-]{36}$/.test(String(b.userId || ''))) throw new HttpError(400, 'Choose a customer.');
    ids = [b.userId];
  } else {
    // A message to everyone can't go twice by a double tap.
    const since = new Date(Date.now() - 5 * 60_000).toISOString();
    const { data: recent } = await admin.from('push_campaigns').select('id').eq('audience', 'all').gte('created_at', since).limit(1);
    if (recent?.length) throw new HttpError(429, 'A message to everyone went out in the last 5 minutes. Please wait before sending another.');
    const { data: users } = await admin.from('profiles').select('id').neq('role', 'admin');
    ids = (users || []).map((u) => u.id);
  }

  const payload = { title, body: text, url, tag: `df-msg-${Date.now()}` };
  let app = 0; let web = 0; let reached = 0;
  for (let i = 0; i < ids.length; i += 6) {
    const results = await Promise.all(ids.slice(i, i + 6).map((uid) => pushToUser(admin, uid, payload).catch(() => ({ sent: 0 }))));
    for (const r of results) {
      if (r.sent > 0) reached += 1;
      if (r.via === 'app') app += r.sent; else web += r.sent || 0;
    }
  }
  await admin.from('push_campaigns').insert({ title, body: text, url, audience, user_id: audience === 'user' ? ids[0] : null, users: ids.length, sent_app: app, sent_web: web, created_by: me.id });
  return { users: ids.length, reached, sentApp: app, sentWeb: web };
}

// ---------- a new job / scholarship / exam / scheme: only to customers it fits, once ----------
async function notifyOpportunity(admin, me, id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ''))) throw new HttpError(400, 'Invalid request');
  const { data: o } = await admin.from('opportunities').select('*').eq('id', id).maybeSingle();
  if (!o || o.status !== 'published' || o.last_date < todayIST()) throw new HttpError(400, 'Only a live update can be sent.');
  // Claim it first, so two taps can't send twice.
  const { data: claimed } = await admin.from('opportunities').update({ notified_at: new Date().toISOString() }).eq('id', id).is('notified_at', null).select('id');
  if (!claimed?.length) throw new HttpError(409, 'Customers were already told about this update.');

  const { data: prefs } = await admin.from('user_prefs').select('*');
  const ids = (prefs || []).filter((p) => fits(o, p)).map((p) => p.user_id);
  const kind = { job: 'New job', scholarship: 'New scholarship', exam: 'New exam', scheme: 'New scheme' }[o.kind] || 'New update';
  const title = `${kind} for you`.slice(0, 80);
  const text = `${o.title} · last date ${fmtDay(o.last_date)}. Tap to see if you can apply.`.slice(0, 200);
  const url = `/updates/${o.id}`;
  const payload = { title, body: text, url, tag: `df-opp-${o.id}` };
  let app = 0; let web = 0; let reached = 0;
  for (let i = 0; i < ids.length; i += 6) {
    const results = await Promise.all(ids.slice(i, i + 6).map((uid) => pushToUser(admin, uid, payload).catch(() => ({ sent: 0 }))));
    for (const r of results) {
      if (r.sent > 0) reached += 1;
      if (r.via === 'app') app += r.sent; else web += r.sent || 0;
    }
  }
  await admin.from('opportunities').update({ notified_users: reached }).eq('id', id);
  await admin.from('push_campaigns').insert({ title, body: text, url, audience: 'match', users: ids.length, sent_app: app, sent_web: web, created_by: me.id });
  return { users: ids.length, reached, sentApp: app, sentWeb: web };
}
