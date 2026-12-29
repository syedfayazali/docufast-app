// E-mail for DocuFast India: one shared design (matches the sign-in e-mails set up in Supabase) and one Brevo sender.
// Every message goes out as HTML plus a plain-text copy (better inbox placement, readable on any device).
// Never throws: sendBrevo returns { sent, reason, detail }.
// Needs env: BREVO_API_KEY, MAIL_FROM  (optional: MAIL_REPLY_TO, MAIL_ADMIN_COPY, SUPPORT_PHONE, SITE_URL)

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const BRAND = {
  name: 'DocuFast India',
  tagline: 'Documents made easy, Delivered to you.',
  email: 'help@docufastindia.com',
  whatsapp: '8374968022',
  hours: 'Mon–Sat, 10:00 AM – 9:00 PM IST',
  address: 'Mahabubnagar, Telangana, India – 509001',
  udyam: 'UDYAM-TS-05-0067577',
};

const C = { navy: '#0A1D4D', gold: '#FFA600', page: '#EEF1F8', ink: '#1B2440', body: '#5B6580', soft: '#8A93AD', line: '#E3E8F4', panel: '#F6F8FD', cream: '#FFF4DB', sub: '#B9C4E6' };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TONES = {
  brand:   { bg: C.gold, fg: C.navy },
  success: { bg: '#D1FAE5', fg: '#065F46' },
  warning: { bg: '#FEF3C7', fg: '#92400E' },
  danger:  { bg: '#FEE2E2', fg: '#991B1B' },
  info:    { bg: '#DBEAFE', fg: '#1E40AF' },
};

const phone = () => String(process.env.SUPPORT_PHONE || BRAND.whatsapp).replace(/\D/g, '').slice(-10);
const prettyPhone = (p) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`;
const strip = (html) => String(html ?? '')
  .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li)>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/**
 * Build one e-mail. Plain strings are escaped for you; anything in an `html` field is used as given.
 * @param {object} o
 * @param {string} o.preheader   grey preview line shown in the inbox list
 * @param {string} [o.badge]     small label above the title, e.g. "Confirmed"
 * @param {'brand'|'success'|'warning'|'danger'|'info'} [o.tone]
 * @param {string} o.title
 * @param {string} [o.name]      greeting name ("Hi Ravi,"); omit for staff e-mails
 * @param {string[]} [o.lines]   short paragraphs (plain text, \n allowed)
 * @param {{label:string,value:string}} [o.highlight]  big boxed value (reference / tracking number)
 * @param {Array<[string,string]>} [o.rows]  detail table
 * @param {string} [o.messageTitle] heading for o.message
 * @param {string} [o.message]   a note from the team (plain text, kept as written)
 * @param {{url:string,label:string}} [o.button]
 * @param {{url:string,label:string}} [o.link]  extra text link under the button
 * @param {string} [o.after]     tip below the button (plain text)
 * @param {string} [o.fine]      small print (plain text)
 * @param {boolean} [o.staff]    internal e-mail: short footer
 * @returns {{html:string,text:string}}
 */
export function layout(o) {
  const okUrl = (u) => /^https?:\/\//i.test(String(u || '').trim());
  if (o.link && !okUrl(o.link.url)) o = { ...o, link: null };
  if (o.button && !okUrl(o.button.url)) o = { ...o, button: null };
  const t = TONES[o.tone] || TONES.brand;
  const p = phone();
  const P = (s, extra = '') => `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.body};${extra}">${s}</p>`;

  const greeting = o.name ? P(`Hi ${esc(firstName(o.name))},`, `color:${C.ink};`) : '';
  const lines = (o.lines || []).filter(Boolean).map((l) => P(esc(l).replace(/\n/g, '<br>'))).join('');

  const highlight = o.highlight?.value ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px;"><tr>
        <td align="center" bgcolor="${C.cream}" style="background-color:${C.cream};border:2px dashed ${C.gold};border-radius:14px;padding:18px 12px;">
          <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${C.body};">${esc(o.highlight.label)}</div>
          <div style="font-family:'SFMono-Regular',Consolas,'Courier New',monospace;font-size:26px;line-height:1.3;font-weight:800;letter-spacing:2px;color:${C.navy};padding-top:6px;word-break:break-all;">${esc(o.highlight.value)}</div>
        </td></tr></table>` : '';

  const rows = (o.rows || []).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');
  const table = rows.length ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.panel}" style="background-color:${C.panel};border:1px solid ${C.line};border-radius:12px;margin:4px 0 18px;">
        ${rows.map(([k, v], i) => `<tr>
          <td valign="top" style="padding:11px 16px;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${FONT};font-size:13px;color:${C.soft};width:38%;">${esc(k)}</td>
          <td valign="top" style="padding:11px 16px;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${FONT};font-size:14px;font-weight:600;color:${C.ink};">${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}
      </table>` : '';

  const message = o.message ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px;"><tr>
        <td style="border-left:4px solid ${C.gold};background-color:${C.panel};border-radius:0 10px 10px 0;padding:14px 16px;font-family:${FONT};">
          <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.soft};padding-bottom:6px;">${esc(o.messageTitle || 'Message from our team')}</div>
          <div style="font-size:15px;line-height:1.6;color:${C.ink};">${esc(o.message).replace(/\n/g, '<br>')}</div>
        </td></tr></table>` : '';

  const button = o.button?.url ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px;"><tr>
        <td align="center" bgcolor="${C.navy}" style="border-radius:12px;background-color:${C.navy};">
          <a href="${esc(o.button.url)}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">${esc(o.button.label || 'Open')} &rarr;</a>
        </td></tr></table>` : '';

  const link = o.link?.url ? P(`${esc(o.link.label || 'Link')}: <a href="${esc(o.link.url)}" target="_blank" style="color:${C.navy};font-weight:600;word-break:break-all;">${esc(o.link.url)}</a>`, 'font-size:14px;') : '';
  const after = o.after ? P(esc(o.after).replace(/\n/g, '<br>'), 'font-size:14px;') : '';
  const fine = o.fine ? `<p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.soft};">${esc(o.fine)}</p>` : '';

  const footer = o.staff
    ? `<tr><td style="padding:18px 32px 24px;border-top:1px solid ${C.line};font-family:${FONT};font-size:12px;line-height:1.6;color:${C.soft};">Internal message from the DocuFast India app. Customers do not see this e-mail.</td></tr>`
    : `<tr><td style="padding:22px 32px;border-top:1px solid ${C.line};font-family:${FONT};font-size:13px;line-height:1.7;color:${C.body};">
          <strong style="color:${C.ink};">Need help?</strong> Email <a href="mailto:${BRAND.email}" style="color:${C.navy};font-weight:600;">${BRAND.email}</a>
          or WhatsApp <a href="https://wa.me/91${p}" style="color:${C.navy};font-weight:600;">${prettyPhone(p)}</a><br>
          <span style="color:${C.soft};">${BRAND.hours}</span>
        </td></tr>
        <tr><td bgcolor="${C.panel}" style="background-color:${C.panel};padding:18px 32px 22px;font-family:${FONT};font-size:11px;line-height:1.7;color:${C.soft};">
          ${BRAND.name} &middot; ${BRAND.address}<br>
          Udyam Reg. No. ${BRAND.udyam}<br>
          ${BRAND.name} is a private assistance service. We are not a government office and not part of any government website.<br>
          You received this e-mail because of an action on your ${BRAND.name} account.
        </td></tr>`;

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background-color:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};font-size:1px;line-height:1px;">${esc(o.preheader || o.title)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;border-radius:18px;overflow:hidden;background-color:#ffffff;">
    <tr><td bgcolor="${C.navy}" style="background-color:${C.navy};padding:24px 32px 0 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="font-family:${FONT};font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">${BRAND.name}<sup style="color:${C.gold};font-size:11px;font-weight:700;">&trade;</sup></td>
        <td align="right" style="font-family:${FONT};font-size:12px;color:${C.sub};">${BRAND.tagline}</td>
      </tr></table>
    </td></tr>
    <tr><td bgcolor="${C.navy}" style="background-color:${C.navy};padding:24px 32px 30px 32px;">
      ${o.badge ? `<span style="display:inline-block;background-color:${t.bg};color:${t.fg};font-family:${FONT};font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;padding:6px 12px;border-radius:999px;">${esc(o.badge)}</span>` : ''}
      <div style="font-family:${FONT};font-size:26px;line-height:1.25;font-weight:800;color:#ffffff;padding-top:${o.badge ? 14 : 0}px;">${esc(o.title)}</div>
    </td></tr>
    <tr><td height="5" bgcolor="${C.gold}" style="background-color:${C.gold};font-size:0;line-height:0;">&nbsp;</td></tr>
    <tr><td style="padding:28px 32px 14px 32px;">
      ${greeting}${lines}${highlight}${table}${message}${button}${link}${after}${fine}
    </td></tr>
    ${footer}
  </table>
</td></tr></table>
</body></html>`;

  const sections = [
    `${BRAND.name}\n${o.title}`,
    [o.name ? `Hi ${firstName(o.name)},` : '', ...(o.lines || []).filter(Boolean)].filter(Boolean).join('\n\n'),
    o.highlight?.value ? `${o.highlight.label}: ${o.highlight.value}` : '',
    rows.map(([k, v]) => `${k}: ${v}`).join('\n'),
    o.message ? `${o.messageTitle || 'Message from our team'}:\n${o.message}` : '',
    [o.button?.url ? `${o.button.label}: ${o.button.url}` : '', o.link?.url ? `${o.link.label || 'Link'}: ${o.link.url}` : ''].filter(Boolean).join('\n'),
    o.after || '',
    o.fine || '',
    o.staff ? '— DocuFast India app (internal)' : `Need help? ${BRAND.email} · WhatsApp ${prettyPhone(p)} · ${BRAND.hours}\n${BRAND.name} · ${BRAND.address} · Udyam ${BRAND.udyam}\n${BRAND.name} is a private assistance service, not a government office.`,
  ];
  const text = sections.filter((x) => String(x).trim()).join('\n\n');

  return { html, text, opts: o };
}

export function firstName(n) {
  const s = String(n || '').trim();
  if (!s) return 'there';
  const f = s.split(/\s+/)[0];
  return f.length > 1 ? f.charAt(0).toUpperCase() + f.slice(1) : s;
}

export function senderFromEnv() {
  const from = process.env.MAIL_FROM || '';
  const m = /^\s*(?:"?([^"<]*?)"?\s*)?<([^>]+)>\s*$/.exec(from);
  return m ? { name: (m[1] || BRAND.name).trim(), email: m[2].trim() } : { name: BRAND.name, email: from.trim() };
}

/** Send one e-mail. Pass `mail` from layout() (or html/text yourself).
 *  With `template` (a key of TEMPLATES in mailTemplates.js) it goes out as that Brevo template, filled
 *  from the same layout() options plus `vars`; with no Brevo template set up, or if Brevo refuses it,
 *  the identical built-in copy goes instead. */
export async function sendBrevo({ to, subject, mail, html, text, bcc, attachment, tags, template, vars }) {
  if (template) return sendTemplate({ to, mail, bcc, attachment, tags, template, vars, subject });
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey || !process.env.MAIL_FROM) {
    const missing = [!apiKey && 'BREVO_API_KEY', !process.env.MAIL_FROM && 'MAIL_FROM'].filter(Boolean).join(' and ');
    return { sent: false, reason: 'mail-not-configured', detail: `Missing ${missing} on the server` };
  }
  if (!to) return { sent: false, reason: 'no-email', detail: 'Customer has no email address' };
  const htmlContent = mail?.html || html;
  const textContent = mail?.text || text || strip(htmlContent);
  try {
    const body = {
      sender: senderFromEnv(), to: [{ email: to }], subject, htmlContent, textContent,
      ...(process.env.MAIL_REPLY_TO ? { replyTo: { email: process.env.MAIL_REPLY_TO, name: BRAND.name } } : {}),
      ...(bcc && bcc !== to ? { bcc: [{ email: bcc }] } : {}),
      ...(attachment ? { attachment } : {}),
      ...(tags ? { tags } : {}),
    };
    const r = await guardedFetch('Brevo', 'https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      console.error('[mail] Brevo', r.status, txt);
      let msg = ''; try { msg = JSON.parse(txt).message || ''; } catch { msg = txt.slice(0, 200); }
      return { sent: false, reason: 'mail-provider-error', detail: `Brevo ${r.status}: ${msg}` };
    }
    return { sent: true };
  } catch (e) {
    console.error('[mail]', e);
    return { sent: false, reason: 'mail-failed', detail: String(e?.message || e) };
  }
}

/** Public site address for links in emails when there is no request (e.g. payment webhooks). Always absolute https. */
export function siteBase() {
  let u = String(process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || 'app.docufastindia.com').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
}

export const siteUrlFrom = (req) => (process.env.SITE_URL || `https://${req?.headers?.host || ''}`).replace(/\/$/, '');

export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const istDate = (d, withTime = true) => new Date(d).toLocaleString('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
  ...(withTime ? { hour: 'numeric', minute: '2-digit', hour12: true } : {}),
}) + (withTime ? ' IST' : '');

// ---- Brevo templates ----
import { guardedFetch } from './breaker.js';
import { TEMPLATES, TEMPLATE_IDS, paramsFrom, localMail, subjectFor } from './mailTemplates.js';

async function sendTemplate({ to, mail, bcc, attachment, tags, template, vars, subject }) {
  const t = TEMPLATES[template];
  if (!t) return sendBrevo({ to, subject, mail, bcc, attachment, tags });
  const params = paramsFrom(mail?.opts || {}, vars || {});
  if (params.after === t.after) params.after = '';
  if (params.fine === t.fine) params.fine = '';
  const id = TEMPLATE_IDS[template];
  if (id && process.env.BREVO_API_KEY && process.env.MAIL_FROM && to) {
    try {
      const r = await guardedFetch('Brevo', 'https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': process.env.BREVO_API_KEY, accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: senderFromEnv(), to: [{ email: to }], templateId: id, params,
          ...(process.env.MAIL_REPLY_TO ? { replyTo: { email: process.env.MAIL_REPLY_TO, name: BRAND.name } } : {}),
          ...(bcc && bcc !== to ? { bcc: [{ email: bcc }] } : {}),
          ...(attachment ? { attachment } : {}),
          tags: [...(tags || []), 'tpl-' + template],
        }),
      });
      if (r.ok) return { sent: true, template: id };
      console.error('[mail] Brevo template', template, id, r.status, (await r.text().catch(() => '')).slice(0, 300));
      // fall through: the built-in copy of the same e-mail
    } catch (e) { console.error('[mail] Brevo template', template, e?.message || e); }
  }
  const local = localMail(template, params);
  return sendBrevo({ to, subject: subjectFor(template, params), html: local.html, text: local.text, bcc, attachment, tags });
}
