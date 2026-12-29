// POST /api/appointment-mail   body: { id, event }
// event: booked | rescheduled | cancelled | completed | no_show
// Sends the customer an e-mail (via Brevo) that matches the appointment's CURRENT state.
// The browser can only ask; this function checks who is asking and what really happened.
// Needs env: BREVO_API_KEY, MAIL_FROM  (optional: MAIL_REPLY_TO, MAIL_ADMIN_COPY, SUPPORT_PHONE)
import { adminClient, requireUser, handler, readJson, send, HttpError, limitOrThrow } from './_lib/core.js';
import { pushToUser, appointmentPush } from './_lib/push.js';
import { sendBrevo, layout } from './_lib/mail.js';

const STATUS_FOR = { booked: 'Booked', rescheduled: 'Booked', cancelled: 'Cancelled', completed: 'Completed', no_show: 'No Show' };

const when = (d) =>
  new Date(d).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) + ' (IST)';
const icsStamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function ics(a, title, where) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DocuFast India//Appointments//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${a.reference}@docufast`, `DTSTAMP:${icsStamp(new Date())}`, `DTSTART:${icsStamp(a.slot_start)}`, `DTEND:${icsStamp(a.slot_end)}`,
    `SUMMARY:${title}`, `LOCATION:${String(where || '').replace(/[\r\n,;]/g, ' ')}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

const COPY = {
  booked:      { subject: (a) => `Appointment confirmed – ${shortWhen(a.slot_start)} (${a.reference})`, badge: 'Confirmed', tone: 'success', title: 'Your appointment is confirmed',
                 line: 'Thank you for booking with DocuFast India. Here are your appointment details.' },
  rescheduled: { subject: (a) => `Appointment rescheduled – now ${shortWhen(a.slot_start)} (${a.reference})`, badge: 'Rescheduled', tone: 'warning', title: 'Your appointment has a new time',
                 line: 'Your appointment has been moved. Please note the new date and time below.' },
  cancelled:   { subject: (a) => `Appointment cancelled – ${a.reference}`, badge: 'Cancelled', tone: 'danger', title: 'Your appointment is cancelled',
                 line: 'This appointment has been cancelled. You are welcome to book a new time whenever it suits you.' },
  completed:   { subject: (a) => `Thank you for visiting – ${a.reference}`, badge: 'Completed', tone: 'success', title: 'Thank you for visiting us',
                 line: 'Your appointment is complete. Keep this e-mail as your record of the visit.' },
  no_show:     { subject: (a) => `We missed you – ${a.reference}`, badge: 'Missed', tone: 'danger', title: 'We missed you today',
                 line: 'We could not meet you at your appointment time, so it has been marked as missed. If you still need help, please book a new time.' },
};

function shortWhen(d) {
  return new Date(d).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
}

export function render({ a, event, location, siteUrl, note }) {
  const c = COPY[event];
  const upcoming = event === 'booked' || event === 'rescheduled';
  const isCall = a.kind === 'Phone callback';
  const mail = layout({
    preheader: upcoming ? `${when(a.slot_start)}${isCall ? ' · we will call you' : location ? ` · ${location}` : ''}` : `${c.title} · ${a.reference}`,
    badge: c.badge, tone: c.tone, title: c.title,
    name: a.customer_name,
    lines: [c.line],
    rows: [
      ['Date & time', when(a.slot_start)],
      ['Type', isCall ? `Phone call – we will call ${a.customer_mobile}` : 'Visit to our office'],
      ...(!isCall && location ? [['Where', location]] : []),
      ['Service', a.service_name || 'General enquiry'],
      ['Reference', a.reference],
      ...(a.purpose ? [['Your note', a.purpose]] : []),
    ],
    message: a.admin_note || '',
    button: { url: `${siteUrl}/my-appointments`, label: upcoming ? 'Manage appointment' : event === 'completed' ? 'View my appointments' : 'Book a new time' },
    after: upcoming
      ? [note, isCall
          ? 'Please keep your phone nearby at this time. You can reschedule or cancel from My Appointments in the app.'
          : 'Please arrive 5–10 minutes early and bring your original documents and one photocopy of each. You can reschedule or cancel from My Appointments in the app.',
        'A calendar file is attached so you can add this to your phone calendar.'].filter(Boolean).join('\n\n')
      : (note && event !== 'completed' ? note : ''),
  });
  return { subject: c.subject(a), mail };
}

export default handler(['POST'], async (req, res) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  await limitOrThrow(admin, `apptmail:${user.id}`, 15, 3600);
  const { id, event } = await readJson(req);
  if (!id || !STATUS_FOR[event]) throw new HttpError(400, 'Invalid request');

  const { data: a } = await admin.from('appointments').select('*').eq('id', id).maybeSingle();
  if (!a) throw new HttpError(404, 'Appointment not found');

  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const isAdmin = prof?.role === 'admin';
  if (a.created_by_id !== user.id && !isAdmin) throw new HttpError(403, 'Not your appointment');
  if (['completed', 'no_show'].includes(event) && !isAdmin) throw new HttpError(403, 'Not allowed');
  if (a.status !== STATUS_FOR[event]) throw new HttpError(409, 'Appointment is not in that state');

  // one e-mail per event per time slot
  const key = `${event}|${new Date(a.slot_start).toISOString()}`;
  if (a.last_mailed === key) return send(res, 200, { sent: false, reason: 'already-sent' });

  // Phone notification first (independent of e-mail; same one-per-event rule via last_mailed).
  const pushMsg = appointmentPush(a, event);
  if (pushMsg) await pushToUser(admin, a.created_by_id, pushMsg);

  // Who gets the e-mail. A customer's own booking goes only to the address they signed in with,
  // so nobody can make DocuFast e-mail a stranger by typing someone else's address into a booking.
  // A booking the team made (no customer account, or made by an admin) keeps the typed address.
  const to = await appointmentRecipient(admin, a);
  if (!to) return send(res, 200, { sent: false, reason: 'no-email' });

  const { data: st } = await admin.from('appointment_settings').select('location,note').eq('id', 'main').maybeSingle();
  const siteUrl = (process.env.SITE_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const { subject, mail } = render({ a, event, location: st?.location, siteUrl, note: st?.note });

  const r = await sendBrevo({
    to, subject, mail, tags: ['appointment', event],
    template: `appointment_${event}`, vars: { ref: a.reference, when: shortWhen(a.slot_start) },
    bcc: ['booked', 'rescheduled', 'cancelled'].includes(event) ? process.env.MAIL_ADMIN_COPY : undefined,
    attachment: event === 'booked' || event === 'rescheduled'
      ? [{ name: `appointment-${a.reference}.ics`, content: Buffer.from(ics(a, `DocuFast India appointment${a.service_name ? ' – ' + a.service_name : ''}`, st?.location)).toString('base64') }]
      : undefined,
  });
  if (!r.sent) return send(res, 200, r);
  const { error: markErr } = await admin.from('appointments').update({ last_mailed: key }).eq('id', id);
  if (markErr) console.error('[appointment-mail] could not save last_mailed (run migration 007?)', markErr.message);
  send(res, 200, { sent: true });
});

async function appointmentRecipient(admin, a) {
  const typed = String(a.customer_email || '').trim();
  if (!a.created_by_id) return typed || null;
  const { data } = await admin.auth.admin.getUserById(a.created_by_id);
  const own = data?.user?.email || null;
  const { data: p } = await admin.from('profiles').select('role').eq('id', a.created_by_id).maybeSingle();
  if (p?.role === 'admin') return typed || own;
  return own;
}
