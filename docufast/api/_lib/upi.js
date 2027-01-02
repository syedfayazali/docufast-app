// Direct UPI payments to the DocuFast HDFC account, confirmed from HDFC's credit e-mails.
//
// How a payment is confirmed (DocuFast Pay, no payment gateway):
//  1. The customer opens DocuFast Pay and taps a UPI app (or the QR). We note the time, the app and,
//     if they said so, the name on the account they pay from (upiStart in create-order).
//  2. They pay the exact price to the DocuFast UPI ID. Our Android app reads the UPI reference the
//     UPI app reports back; on the web the customer can type its last 4 digits if it takes long.
//  3. HDFC e-mails a credit alert. Gmail forwards it to upi@pay.docufastindia.com, where a Cloudflare
//     e-mail worker signs it with UPI_MAIL_SECRET and posts it to /api/upi-mail.
//  4. We accept it only if the HMAC is right, HDFC's own DKIM signature checks out, it is from
//     alerts@hdfcbank.bank.in and it is for our account. Then the exact amount finds the order.
//     Each UPI reference is saved once, so the same credit can never confirm two orders.
import crypto from 'node:crypto';
import { markPaid, HttpError } from './core.js';
import { pushToAdmins } from './push.js';

const BANK_FROM = /^alerts@hdfcbank\.(bank\.in|net|com)$/i;
const BANK_DKIM = /(^|\.)hdfcbank\.(bank\.in|net|com)$/i;
const MAX_SKEW_MS = 10 * 60 * 1000;
const LATE_HOURS = 24;   // a UPI reference the customer gave still matches this long
const WINDOW_MIN = 20;   // clue matching: the customer started paying at most this long before the e-mail

export const accountLast4 = () => String(process.env.UPI_ACCOUNT_LAST4 || '').replace(/\D/g, '').slice(-4);

/** The Cloudflare worker's signature over "time.rawEmail" (hex HMAC-SHA256 with UPI_MAIL_SECRET). */
export function verifyWorkerSignature(headers, raw) {
  const secret = process.env.UPI_MAIL_SECRET;
  if (!secret) return false;
  const time = String(headers['x-df-time'] || ''), sig = String(headers['x-df-sig'] || '');
  if (!/^\d{10,16}$/.test(time) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Math.abs(Date.now() - Number(time)) > MAX_SKEW_MS) return false;
  const want = crypto.createHmac('sha256', secret).update(time + '.').update(raw).digest();
  const got = Buffer.from(sig, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** Read an HDFC UPI credit alert. Returns null if the text is not one. */
export function parseHdfcCredit(text) {
  const t = String(text || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ');
  if (!/credited/i.test(t)) return null;
  const amt = t.match(/Rs\.?\s?([\d,]+(?:\.\d{1,2})?)\s+(?:has been|is)\s+(?:successfully\s+)?credited/i);
  const ref = t.match(/UPI\s+(?:transaction\s+)?Reference\s+(?:No\.?|number)\s*(?:is)?\s*:?\s*(\d{10,16})/i);
  if (!amt || !ref) return null;
  const last4 = (t.match(/account\s+(?:ending\s+(?:in\s+)?|\*+|XX+)(\d{4})/i) || [])[1] || null;
  const date = (t.match(/Date:\s*([0-9]{2}-[0-9]{2}-[0-9]{2,4})/i) || t.match(/on\s+([0-9]{2}-[0-9]{2}-[0-9]{2,4})/i) || [])[1] || null;
  let sender = (t.match(/Sender:\s*([^\n]{1,160})/i) || t.match(/by VPA\s+(\S{3,80})/i) || [])[1] || null;
  if (sender) { sender = sender.split(/\s+(?:UPI\s+Ref|Reference|Date:|Thank|If you|Regards)/i)[0]; const close = sender.indexOf(')'); if (close > 0) sender = sender.slice(0, close + 1); }
  const { name, vpa } = splitSender(sender);
  return { amount: Math.round(Number(amt[1].replace(/,/g, '')) * 100) / 100, ref: ref[1], last4, date, sender: sender ? sender.trim() : null, name, vpa };
}

/** "SYED FAYAZ ALI (VPA: ******9022@ptyes)" -> { name: 'SYED FAYAZ ALI', vpa: '******9022@ptyes' } */
export function splitSender(s) {
  const t = String(s || '').trim();
  const vpa = (t.match(/([\w.*\-]{2,80}@[a-z][\w.]{1,40})/i) || [])[1] || null;
  let name = t.replace(/\(?\s*VPA\s*:?\s*[^)]*\)?/i, '').replace(/[\w.*\-]{2,80}@[a-z][\w.]{1,40}/i, '').replace(/[^A-Za-z .]/g, ' ').replace(/\s+/g, ' ').trim();
  if (name.length < 2) name = null;
  return { name, vpa: vpa ? vpa.toLowerCase() : null };
}

/**
 * Is this a real HDFC alert? Either HDFC's own DKIM signature checks out here, or (as mail saved by
 * Gmail can come back with changed line breaks) Gmail's own check on arrival said so: the topmost
 * Authentication-Results header, added by mx.google.com, shows dkim=pass for hdfcbank and dmarc=pass.
 * Trusting Gmail's header is safe here only because the request itself is signed with UPI_MAIL_SECRET
 * by our own script in the docufast.india@gmail.com account (checked before this is called), and
 * Gmail puts its own result above anything a sender could have written into the mail.
 * Throws 400 if neither holds.
 */
export async function readBankMail(raw) {
  const { authenticate } = await import('mailauth');
  const { simpleParser } = await import('mailparser');
  let buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  if (!buf.includes('\r\n') && buf.includes('\n')) buf = Buffer.from(buf.toString('latin1').replace(/\n/g, '\r\n'), 'latin1');
  const auth = await authenticate(buf, { trustReceived: false });
  const results = auth?.dkim?.results || [];
  const dkimOk = results.some(r => r?.status?.result === 'pass' && BANK_DKIM.test(String(r.signingDomain || '')));
  const mail = await simpleParser(buf);
  const from = String(mail.from?.value?.[0]?.address || '');
  if (!BANK_FROM.test(from)) throw new HttpError(400, 'not from the bank');
  const top = (mail.headerLines || []).find(h => h.key === 'authentication-results');
  const ar = String(top?.line || '').replace(/\s+/g, ' ');
  const googleOk = /^Authentication-Results: mx\.google\.com;/i.test(ar)
    && /\bdkim=pass\b[^;]*header\.(?:i=@|d=)(?:[\w-]+\.)*hdfcbank\.(?:bank\.in|net|com)\b/i.test(ar)
    && /\bdmarc=pass\b/i.test(ar);
  if (!dkimOk && !googleOk) {
    const why = results.map(r => `${r.signingDomain || '?'}=${r?.status?.result || '?'}`).join(',') || 'none';
    throw new HttpError(400, `bank signature did not verify (dkim ${why}; gmail ${ar ? ar.slice(0, 160) : 'none'})`);
  }
  const text = mail.text || String(mail.html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ');
  return { text, subject: mail.subject || '', via: dkimOk ? 'dkim' : 'gmail' };
}

// ---------------------------------------------------------------- clues
// Which UPI app a UPI ID's bank handle belongs to (the end of the sender's UPI ID in the e-mail).
const HANDLES = {
  gpay: ['okaxis', 'okhdfcbank', 'okicici', 'oksbi'],
  phonepe: ['ybl', 'ibl', 'axl'],
  paytm: ['paytm', 'ptyes', 'ptaxis', 'pthdfc', 'ptsbi'],
  bhim: ['upi'],
  amazonpay: ['apl', 'yapl', 'rapl'],
  cred: ['axisb'],
};
export function appOfVpa(vpa) {
  const h = String(vpa || '').split('@')[1]?.toLowerCase();
  if (!h) return null;
  for (const [app, list] of Object.entries(HANDLES)) if (list.includes(h)) return app;
  return null;
}
const words = s => String(s || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(w => w.length > 1);
/** Same person? All words of the shorter name are in the longer one (at least 2 words, or 1 long one). */
export function sameName(a, b) {
  const x = words(a), y = words(b);
  if (!x.length || !y.length) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length === 1 && short[0].length < 4) return false;
  return short.every(w => long.includes(w) || long.some(l => l.length === 1 ? false : (w.length === 1 && l[0] === w)));
}
/** The digits the bank shows of the sender's UPI ID ("******9022@ptyes" -> "9022"). */
const vpaDigits = vpa => (String(vpa || '').split('@')[0].match(/(\d{4,})$/) || [])[1] || '';
const phoneDigits = p => String(p || '').replace(/\D/g, '').slice(-10);

async function context(admin, pay) {
  const [{ data: app }, { data: prof }, { data: payers }] = await Promise.all([
    pay.application_id ? admin.from('applications').select('customer_name, customer_mobile').eq('id', pay.application_id).maybeSingle() : { data: null },
    pay.created_by_id ? admin.from('profiles').select('full_name').eq('id', pay.created_by_id).maybeSingle() : { data: null },
    pay.created_by_id ? admin.from('upi_payers').select('sender_name, sender_vpa').eq('user_id', String(pay.created_by_id)).limit(20) : { data: [] },
  ]);
  return {
    names: [pay.customer_name, app?.customer_name, prof?.full_name, pay.upi_payer_name].filter(Boolean),
    phone: phoneDigits(app?.customer_mobile),
    payers: payers || [],
  };
}

/** What in the credit e-mail points at this payment. */
export function clues(credit, pay, ctx) {
  const name = credit.sender_name, vpa = credit.sender_vpa;
  const out = [];
  if (pay.upi_client_ref && pay.upi_client_ref === credit.upi_ref) out.push('ref');
  if (pay.upi_claim4 && String(credit.upi_ref).endsWith(pay.upi_claim4)) out.push('ref4');
  if (name && ctx.names.some(n => sameName(n, name))) out.push('name');
  const d = vpaDigits(vpa);
  if (d && ctx.phone.length === 10 && ctx.phone.endsWith(d.slice(-Math.min(d.length, 10)))) out.push('phone');
  const app = appOfVpa(vpa);
  if (app && pay.upi_app && pay.upi_app === app) out.push('app');
  if (vpa && ctx.payers.some(p => p.sender_vpa === vpa && (!p.sender_name || !name || sameName(p.sender_name, name)))) out.push('known');
  return out;
}

/** Sure enough to confirm without the office? */
export function decide(found) {
  if (found.includes('ref') || found.includes('ref4') || found.includes('known')) return true;
  return found.filter(c => ['name', 'phone', 'app'].includes(c)).length >= 2;
}

// ---------------------------------------------------------------- matching
async function confirm(admin, pay, credit, found) {
  await markPaid({ admin, pay, method: 'upi', utr: credit.upi_ref });
  await admin.from('upi_credits').update({ status: 'matched', payment_id: pay.id, matched_at: new Date().toISOString(), match_info: { clues: found } }).eq('id', credit.id).eq('status', 'unmatched');
  if (pay.created_by_id && (credit.sender_vpa || credit.sender_name)) {
    await admin.from('upi_payers').upsert({ user_id: String(pay.created_by_id), sender_name: credit.sender_name, sender_vpa: credit.sender_vpa, last_used: new Date().toISOString() },
      { onConflict: 'user_id,sender_vpa,sender_name' });
  }
  return { matched: true, payment_id: pay.id, clues: found };
}

/**
 * Find the order for one unmatched credit.
 *  - A payment whose customer side gave this exact UPI reference (Android app) or its last 4 digits
 *    (typed) is confirmed at once (within 24 hours).
 *  - Otherwise only payments of that exact amount that started in the last WINDOW_MIN minutes count,
 *    and one is confirmed only if it alone is sure enough (decide): a saved payer, or two of
 *    sender name / phone digits / UPI app.
 *  - Anything else waits for the office. A credit no online order waits for (a counter payment) is
 *    left as "ignored" and never confirms an order.
 */
export async function matchCredit(admin, credit, { alert = true } = {}) {
  const at = new Date(credit.received_at || Date.now()).getTime();
  const { data: waiting } = await admin.from('payments').select('*')
    .eq('status', 'Pending').eq('upi_amount', credit.amount)
    .gt('upi_started_at', new Date(at - LATE_HOURS * 3600e3).toISOString()).limit(50);
  const list = waiting || [];
  const scored = [];
  for (const pay of list) scored.push({ pay, found: clues(credit, pay, await context(admin, pay)) });

  const byRef = scored.filter(s => s.found.includes('ref') || s.found.includes('ref4'));
  if (byRef.length === 1) return confirm(admin, byRef[0].pay, credit, byRef[0].found);

  const recent = scored.filter(s => {
    const t = new Date(s.pay.upi_started_at).getTime();
    return t <= at + 2 * 60e3 && at - t <= WINDOW_MIN * 60e3;
  });
  const sure = recent.filter(s => decide(s.found));
  if (byRef.length === 0 && sure.length === 1) return confirm(admin, sure[0].pay, credit, sure[0].found);

  const maybe = byRef.length ? byRef : recent;
  const note = maybe.length === 0
    ? (list.length ? 'Amount matches an older order only: check by hand' : 'No online order waits for this amount (counter payment?)')
    : sure.length > 1 || byRef.length > 1 ? `Fits ${Math.max(sure.length, byRef.length)} orders: check by hand` : 'Amount matches but not enough other clues: check by hand';
  const status = list.length ? 'unmatched' : 'ignored';
  await admin.from('upi_credits').update({
    note, status,
    match_info: { candidates: scored.map(s => ({ payment_id: s.pay.id, ref: s.pay.application_ref, clues: s.found })) },
  }).eq('id', credit.id).in('status', ['unmatched', 'ignored']);
  if (alert && list.length) {
    try { await pushToAdmins(admin, { title: 'UPI payment to check', body: `₹${credit.amount} from ${credit.sender_name || 'a customer'} · ${note}. Open DocuFast Pay to match it.`, url: '/admin-payments', tag: `upi-${credit.upi_ref}` }); } catch { /* best effort */ }
  }
  return { matched: false, note };
}

/** Save a credit e-mail once and try to match it. */
export async function recordCredit(admin, c) {
  const last4 = accountLast4();
  if (!last4) throw new HttpError(503, 'UPI_ACCOUNT_LAST4 is not set');
  if (c.last4 && c.last4 !== last4) throw new HttpError(400, 'not our account');
  const { data: ins, error } = await admin.from('upi_credits')
    .insert({ upi_ref: c.ref, amount: c.amount, credited_on: c.date, sender: c.sender, sender_name: c.name, sender_vpa: c.vpa, account_last4: c.last4 })
    .select().maybeSingle();
  if (error) {
    if (error.code === '23505') return { duplicate: true };          // this UPI reference was seen before
    throw new HttpError(500, error.message);
  }
  return matchCredit(admin, ins);
}

/** The customer's side gave a UPI reference (or its last 4 digits): try the credits that have come in. */
export async function matchPayment(admin, pay) {
  const since = new Date(Date.now() - LATE_HOURS * 3600e3).toISOString();
  const { data: credits } = await admin.from('upi_credits').select('*')
    .in('status', ['unmatched', 'ignored']).eq('amount', pay.upi_amount).gt('received_at', since).limit(50);
  for (const c of credits || []) {
    const hit = (pay.upi_client_ref && c.upi_ref === pay.upi_client_ref) || (pay.upi_claim4 && c.upi_ref.endsWith(pay.upi_claim4));
    if (!hit) continue;
    const r = await matchCredit(admin, c, { alert: false });
    if (r.matched && r.payment_id === pay.id) return true;
  }
  return false;
}

/** Office: match a credit to an order by hand (the admin checked it). */
export async function matchCreditByHand(admin, creditId, paymentId) {
  const { data: c } = await admin.from('upi_credits').select('*').eq('id', creditId).maybeSingle();
  if (!c) throw new HttpError(404, 'Credit not found');
  if (c.status === 'matched') throw new HttpError(409, 'Already matched');
  const { data: pay } = await admin.from('payments').select('*').eq('id', paymentId).maybeSingle();
  if (!pay) throw new HttpError(404, 'Payment not found');
  if (pay.status === 'Paid') throw new HttpError(409, 'That order is already paid');
  await confirm(admin, pay, c, ['office']);
  await admin.from('upi_credits').update({ note: 'Matched by the office' }).eq('id', c.id);
  return { matched: true };
}
