// POST /api/push-send  { type: 'status' | 'update' | 'translation', id }   (admin only)
//   status: id = application id  -> tells the customer the application's CURRENT status
//   translation: id = translation id -> sends the finished PDF to the chat, or an app alert
//   update: id = update id       -> tells the customer about a new (non-private) update
// The browser only asks; the message is built here from what is really in the database.
import { adminClient, requireUser, handler, readJson, send, HttpError } from './_lib/core.js';
import { pushToUser, statusPush, translationPush, updatePush } from './_lib/push.js';
import { waConfigured } from './_lib/whatsapp.js';
import { sendStatusUpdate, statusUpdateOnInstagram } from './_lib/wa-bot.js';
import { igConfigured, sendInstagram } from './_lib/instagram.js';
import { deliverTranslation } from './_lib/wa-translation.js';

export default handler(['POST'], async (req, res) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  const { type, id } = await readJson(req);

  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');
  if (!id || !['status', 'update', 'translation'].includes(type)) throw new HttpError(400, 'Invalid request');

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
