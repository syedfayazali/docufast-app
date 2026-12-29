// POST /api/application-update-mail   body: { id }   (admin only)
// E-mails the customer one update (note / reference number) the team just posted.
import { adminClient, requireUser, handler, readJson, send, HttpError } from './_lib/core.js';
import { sendBrevo, layout, siteUrlFrom } from './_lib/mail.js';

export default handler(['POST'], async (req, res) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');

  const { id } = await readJson(req);
  if (!id) throw new HttpError(400, 'Invalid request');
  const { data: u } = await admin.from('application_updates').select('*').eq('id', id).maybeSingle();
  if (!u) throw new HttpError(404, 'Update not found');
  if (u.is_private) return send(res, 200, { sent: false, reason: 'private-note' });
  if (u.mailed_at) return send(res, 200, { sent: false, reason: 'already-sent' });

  const { data: a } = await admin.from('applications').select('*').eq('id', u.application_id).maybeSingle();
  if (!a) throw new HttpError(404, 'Application not found');
  let to = a.customer_email;
  if (!to && a.created_by_id) to = (await admin.auth.admin.getUserById(a.created_by_id)).data?.user?.email;

  const title = u.title || 'New update on your application';
  const mail = layout({
    preheader: u.ref_number ? `${u.ref_label || 'Reference number'}: ${u.ref_number} · ${a.service_name}` : `${title} · ${a.service_name} (${a.reference})`,
    badge: 'Application update', tone: 'info',
    title,
    name: a.customer_name,
    lines: [`There is a new update on your ${a.service_name} application.`],
    highlight: u.ref_number ? { label: u.ref_label || 'Reference number', value: u.ref_number } : null,
    rows: [['Application', a.reference], ['Service', a.service_name], ['Status', a.status]],
    message: u.message || '',
    messageTitle: 'Update from our team',
    button: { url: `${siteUrlFrom(req)}/applications/${a.id}`, label: 'View my application' },
    link: u.link ? { url: u.link, label: 'Useful link' } : null,
    fine: u.ref_number ? 'Please keep this number safe. You may need it to track your application on the official portal.' : '',
  });
  const r = await sendBrevo({ to, subject: `${title} – ${a.service_name} (${a.reference})`, mail, bcc: process.env.MAIL_ADMIN_COPY, tags: ['application-update'],
    template: 'application_update', vars: { title, service: a.service_name, ref: a.reference } });
  if (r.sent) await admin.from('application_updates').update({ mailed_at: new Date().toISOString() }).eq('id', id);
  send(res, 200, r);
});
