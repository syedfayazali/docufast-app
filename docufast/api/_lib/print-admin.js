// The print network inside the app's admin: /api/print-admin/<path> (rewritten to /api/print-push?admin=<path>).
// Only a signed-in app admin; the request goes on to the print system's owner API, which trusts this app's
// own Vercel sign-in token (live deployment only, no shared secret) and logs the admin's e-mail.
import { adminClient, requireUser, send, HttpError } from './core.js';
import { PRINT_BASE } from './wa-print.js';

// Only these print-system routes, nothing else (owner API + a shop's owner settings).
const ALLOWED = /^(owner\/(stats|jobs|shops|reports|feedback|services|coupons|delivery|partners|leads|subscriptions|free-accounts|referrals|accounts|campaigns|audit|refund)(\/[\w-]{1,64})?|shops\/[\w-]{1,64})$/;

export async function printAdmin(req, res) {
  const path = String(req.query.admin || '').replace(/^\/+|\/+$/g, '');
  if (!ALLOWED.test(path)) throw new HttpError(404, 'Not found');
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) throw new HttpError(405, 'Method not allowed');
  const admin = adminClient();
  const user = await requireUser(req, admin);
  const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (prof?.role !== 'admin') throw new HttpError(403, 'Not allowed');

  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(req.query || {})) if (k !== 'admin' && typeof v === 'string') q.set(k, v.slice(0, 200));
  const { getVercelOidcToken } = await import('@vercel/functions/oidc');
  let body;
  if (req.method !== 'GET') {
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > 200_000) throw new HttpError(413, 'Too large'); chunks.push(c); }
    body = chunks.length ? Buffer.concat(chunks).toString('utf8') : '{}';
  }
  const r = await fetch(`${PRINT_BASE}/api/${path}${q.toString() ? '?' + q : ''}`, {
    method: req.method,
    headers: { authorization: 'Bearer ' + (await getVercelOidcToken()), 'x-df-admin': user.email || user.id, ...(body ? { 'content-type': 'application/json' } : {}) },
    body,
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { error: 'The print system answered: ' + r.status }; }
  return send(res, r.status, hideSecrets(json));
}

// Shop keys, PIN hashes and tokens never leave the server, even to an admin's browser.
const SECRET = /(^api_key$|_key$|pin|hash|secret|token|password)/i;
export function hideSecrets(v, depth = 0) {
  if (depth > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => hideSecrets(x, depth + 1));
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!SECRET.test(k)) out[k] = hideSecrets(x, depth + 1);
  return out;
}
