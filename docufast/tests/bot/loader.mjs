const STUB = new URL('./stub.mjs', import.meta.url).href;
const PKGS = ['web-push', '@supabase/supabase-js', '@cantoo/pdf-lib', '@vercel/blob/client', '@vercel/functions/oidc'];
export async function resolve(spec, ctx, next) {
  if (PKGS.includes(spec)) return { url: STUB, shortCircuit: true };
  return next(spec, ctx);
}
