// Checks a token signed by the DocuFast print system when it runs on its own server (Oracle), where
// Vercel's sign-in token does not exist. The print server keeps its own RSA key and publishes the
// public half at <print address>/.well-known/df-jwks.json. Only addresses listed in PRINT_ISSUERS are
// trusted (default: the live print site). No shared secret exists.
import crypto from 'node:crypto';

const issuers = () => String(process.env.PRINT_ISSUERS || 'https://print.docufastindia.com')
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
// The token is made for this app: SITE_URL (the live app), or any extra address in APP_AUDIENCES.
const audiences = () => [process.env.SITE_URL || 'https://app.docufastindia.com', ...String(process.env.APP_AUDIENCES || '').split(',')]
  .map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const cache = new Map();   // issuer -> { keys, at }
async function keysOf(iss, fetchImpl, fresh = false) {
  const c = cache.get(iss);
  if (!fresh && c && Date.now() - c.at < 3600_000) return c.keys;
  const r = await fetchImpl(`${iss}/.well-known/df-jwks.json`);
  if (!r.ok) throw new Error('jwks ' + r.status);
  const keys = (await r.json()).keys || [];
  cache.set(iss, { keys, at: Date.now() });
  return keys;
}
const b64 = (s) => Buffer.from(s, 'base64url');

/** Claims of a valid, current print-server token, else null. Never throws. */
export async function verifyPrintJwt(token, { fetchImpl = fetch } = {}) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const head = JSON.parse(b64(parts[0])), claims = JSON.parse(b64(parts[1]));
    if (head.alg !== 'RS256') return null;
    const iss = String(claims.iss || '').replace(/\/$/, '');
    if (!issuers().includes(iss) || claims.sub !== 'docufast-print') return null;
    let jwk = (await keysOf(iss, fetchImpl)).find((k) => k.kid === head.kid);
    if (!jwk) jwk = (await keysOf(iss, fetchImpl, true)).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = crypto.createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' });
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, b64(parts[2]));
    const now = Math.floor(Date.now() / 1000);
    const aud = (Array.isArray(claims.aud) ? claims.aud : [claims.aud]).map((a) => String(a).replace(/\/$/, ''));
    if (!ok || !aud.some((a) => audiences().includes(a)) || !(claims.exp > now) || claims.exp - now > 600 || (claims.nbf && claims.nbf > now + 60)) return null;
    return claims;
  } catch { return null; }
}

/** Only for tests. */
export function _resetPrintJwtCache() { cache.clear(); }
