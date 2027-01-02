// POST /api/print-push  { ref, title, body, url, tag, waBody?, rate?, help? }
// Called only by the DocuFast print system (print.docufastindia.com) when a customer's print order
// changes (printed, rider on the way, delivered...). It proves who it is with the sign-in token
// Vercel gives every function of the "docufast" project (OIDC), so there is no shared secret.
// ref = the customer's private print reference (print_refs.ref); we find the user and notify them.
import crypto from 'node:crypto';
import { adminClient, handler, readJson, send, HttpError } from './_lib/core.js';
import { pushToUser } from './_lib/push.js';
import { printUpdateOnWhatsApp, printUpdateOnInstagram } from './_lib/wa-bot.js';
import { isIg } from './_lib/instagram.js';
import { printAdmin } from './_lib/print-admin.js';
import { riderEvent } from './_lib/rider-events.js';

const TEAM = process.env.VERCEL_TEAM_SLUG || 'fayazs-projects-3047564a';
const ISSUER = `https://oidc.vercel.com/${TEAM}`;
const AUDIENCE = `https://vercel.com/${TEAM}`;
const PRINT_PROJECT = process.env.PRINT_PROJECT_NAME || 'docufast';

let jwks = null, jwksAt = 0;
async function keys() {
  if (!jwks || Date.now() - jwksAt > 3600_000) {
    const r = await fetch(`${ISSUER}/.well-known/jwks`);
    if (!r.ok) throw new HttpError(503, 'Could not check the caller');
    jwks = (await r.json()).keys || []; jwksAt = Date.now();
  }
  return jwks;
}
const b64 = (s) => Buffer.from(s, 'base64url');

/** Verifies a Vercel OIDC token (RS256) and returns its claims, or throws 401. */
export async function verifyVercelToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new HttpError(401, 'Not allowed');
  let head, claims;
  try { head = JSON.parse(b64(parts[0])); claims = JSON.parse(b64(parts[1])); } catch { throw new HttpError(401, 'Not allowed'); }
  if (head.alg !== 'RS256') throw new HttpError(401, 'Not allowed');
  let jwk = (await keys()).find((k) => k.kid === head.kid);
  if (!jwk) { jwks = null; jwk = (await keys()).find((k) => k.kid === head.kid); }   // keys rotated
  if (!jwk) throw new HttpError(401, 'Not allowed');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), b64(parts[2]));
  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!ok || claims.iss !== ISSUER || !aud.includes(AUDIENCE) || !(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) {
    throw new HttpError(401, 'Not allowed');
  }
  if (claims.project !== PRINT_PROJECT) throw new HttpError(403, 'Not allowed');
  return claims;
}

const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
// Chat text keeps its line breaks (the payment receipt is several lines).
const cleanLines = (s, n) => String(s || '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);

export default handler(['POST', 'GET', 'PATCH', 'DELETE'], async (req, res) => {
  // The print network in the app's admin shares this function (the free plan allows 12).
  if (req.query && req.query.admin) return printAdmin(req, res);
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');
  const auth = String(req.headers.authorization || '');
  await verifyVercelToken(auth.startsWith('Bearer ') ? auth.slice(7) : '');
  const b = await readJson(req);
  // DF Rider scanned an office job (bill by doorstep delivery, application order): tracking + register.
  if (b.riderEvent) return send(res, 200, await riderEvent(adminClient(), b.riderEvent));
  const ref = String(b.ref || '');
  if (!/^[a-f0-9]{32,80}$/.test(ref) || !b.title) throw new HttpError(400, 'Invalid request');
  // only links inside this app
  const url = /^\/[\w\-/?=&%.]*$/.test(String(b.url || '')) ? b.url : '/orders?type=print';

  const admin = adminClient();
  const { data: row } = await admin.from('print_refs').select('user_id').eq('ref', ref).maybeSingle();
  if (!row) {
    // A print order placed on WhatsApp: tell the customer in that chat.
    const { data: wa } = await admin.from('wa_print_refs').select('phone').eq('ref', ref).maybeSingle();
    if (!wa) return send(res, 200, { sent: 0, reason: 'unknown-ref' });
    // A print order placed on Instagram ("ig:<id>"): tell the customer there, or on the WhatsApp they linked.
    // waBody: the print system's words for chat customers (the app's "tap to rate" / "open the app" mean
    // nothing there); rate (order code) adds a Rate order button, help a Talk to us button.
    const msg = {
      title: clean(b.title, 80), body: b.waBody ? cleanLines(b.waBody, 900) : clean(b.body, 400),
      rate: /^[A-Z0-9]{4,16}$/.test(String(b.rate || '')) ? String(b.rate) : null, help: b.help === true,
    };
    // The payment receipt as a picture (PNG, base64): sent with a short caption; the text above is the fallback.
    const png = typeof b.image === 'string' && b.image.length < 1200000 ? Buffer.from(b.image, 'base64') : null;
    if (png && png.length > 100 && png.subarray(1, 4).toString('latin1') === 'PNG') {
      msg.image = png; msg.caption = cleanLines(b.caption || b.title, 300);
    }
    // The rider's selfie (JPEG, base64) with the "Rider assigned" message; the text alone if it can't go.
    const jpg = !msg.image && typeof b.photo === 'string' && b.photo.length < 700000 ? Buffer.from(b.photo, 'base64') : null;
    if (jpg && jpg.length > 200 && jpg[0] === 0xff && jpg[1] === 0xd8 && jpg[2] === 0xff) msg.photo = jpg;
    // A paid scan: WhatsApp sends the file itself (its key lets WhatsApp fetch it from the print site).
    const sf = b.scanFile || {};
    if (/^S[A-Z0-9]{5}$/.test(String(sf.code || '')) && /^[A-Z0-9]{10}$/.test(String(sf.key || ''))) msg.scanFile = { code: String(sf.code), key: String(sf.key) };
    if (isIg(wa.phone)) return send(res, 200, await printUpdateOnInstagram(admin, wa.phone, msg));
    return send(res, 200, await printUpdateOnWhatsApp(wa.phone, msg));
  }
  if (b.waOnly) return send(res, 200, { sent: 0, reason: 'app-user' });   // the app already shows this
  send(res, 200, await pushToUser(admin, row.user_id, {
    title: clean(b.title, 80), body: clean(b.body, 160), url, tag: clean(b.tag, 60) || undefined,
  }, { app: false }));   // the print system already tried the app
});
