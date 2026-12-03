// Files shared into the app from another app ("Share -> DocuFast" in the gallery).
// The service worker (public/sw.js) receives them and keeps them in this cache on the phone
// only; nothing is uploaded until the customer orders at a shop and agrees to the print terms.
export const SHARE_CACHE = "docufast-shared";
export const LAST_SHOP_KEY = "df_last_print_shop";

export async function getSharedFiles() {
  if (!("caches" in window)) return [];
  const c = await caches.open(SHARE_CACHE);
  const keys = (await c.keys()).sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }));
  const out = [];
  for (const k of keys) {
    const r = await c.match(k);
    if (!r) continue;
    const blob = await r.blob();
    const name = decodeURIComponent(r.headers.get("x-name") || "file");
    out.push(new File([blob], name, { type: blob.type || r.headers.get("content-type") || "" }));
  }
  return out;
}
export async function clearSharedFiles() {
  if ("caches" in window) await caches.delete(SHARE_CACHE).catch(() => {});
}
export const rememberShop = (slug) => { try { localStorage.setItem(LAST_SHOP_KEY, slug); } catch { /* ignore */ } };
export const lastShop = () => { try { return localStorage.getItem(LAST_SHOP_KEY); } catch { return null; } };
