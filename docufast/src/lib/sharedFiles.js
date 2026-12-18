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
// Same rules as the service worker's share handler: photos, PDFs and Word files only, 10 at most.
const SHARE_TYPES = /^(image\/|application\/pdf$|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document$)/;
const typeOf = (f) => f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : /\.docx$/i.test(f.name) ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : /\.jpe?g$/i.test(f.name) ? "image/jpeg" : /\.png$/i.test(f.name) ? "image/png" : "");
export async function putSharedFiles(list) {
  if (!("caches" in window)) return 0;
  const files = list.filter((f) => f && f.size > 0 && SHARE_TYPES.test(typeOf(f))).slice(0, 10);
  await caches.delete(SHARE_CACHE);
  const c = await caches.open(SHARE_CACHE);
  await Promise.all(files.map((f, i) => c.put(`/shared/${i}`, new Response(f, { headers: { "content-type": typeOf(f), "x-name": encodeURIComponent(f.name || `file-${i + 1}`) } }))));
  return files.length;
}
export async function clearSharedFiles() {
  if ("caches" in window) await caches.delete(SHARE_CACHE).catch(() => {});
}
export const rememberShop = (slug) => { try { localStorage.setItem(LAST_SHOP_KEY, slug); } catch { /* ignore */ } };
export const lastShop = () => { try { return localStorage.getItem(LAST_SHOP_KEY); } catch { return null; } };
