// Proves to the print system (print.docufastindia.com) that a call really comes from this app.
// On Vercel: Vercel's own sign-in token for this project (OIDC), as before.
// On Cloudflare: a short token the Worker signs with its own key (worker/appKey.js); the key is
// made inside the Worker, never seen by anyone, and its public half is published at
// /.well-known/df-jwks.json so the print system can check the signature. No shared secret.

/** True when this server can prove itself (false only in local tests). */
export function canProveApp() {
  return !!process.env.VERCEL || typeof globalThis.__dfAppToken === 'function';
}

/** A short-lived token for calls to the print system. */
export async function appToken() {
  if (typeof globalThis.__dfAppToken === 'function') return globalThis.__dfAppToken();
  const { getVercelOidcToken } = await import('@vercel/functions/oidc');
  return getVercelOidcToken();
}
