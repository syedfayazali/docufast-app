import { supabase } from "@/lib/supabase";

// "Print near you": partnered print shops come from the DocuFast print system (print.docufastindia.com).
export const PRINT_BASE = (import.meta.env.VITE_PRINT_BASE || "https://print.docufastindia.com").replace(/\/$/, "");

async function getJson(path) {
  const r = await fetch(PRINT_BASE + path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not load shops");
  return j;
}
// Small cache so going back and forth between the list and a shop shows data at once,
// then refreshes quietly. Kept for this app session only.
const CACHE_KEY = "df_print_cache_v1";
const cache = (() => { try { return JSON.parse(sessionStorage.getItem(CACHE_KEY)) || {}; } catch { return {}; } })();
const save = () => { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* storage full or blocked */ } };

export const cachedShops = () => cache.list || null;
export const cachedShop = (slug) => cache.shop?.[slug] || cache.list?.find((s) => s.slug === slug) || null;

export const listShops = (pos) => getJson("/api/nearby" + (pos ? `?lat=${pos.lat.toFixed(4)}&lng=${pos.lng.toFixed(4)}` : "")).then((j) => {
  cache.list = j.shops; save(); return j.shops;
});
export const getShop = (slug) => getJson("/api/nearby/" + encodeURIComponent(slug)).then((j) => {
  cache.shop = { ...(cache.shop || {}), [slug]: j.shop }; save(); return j;
});

// The ref (from my_print_ref) goes in the #hash so it is never sent to a server in the URL.
// embed: shown inside the app (the print page hides its own header and keeps links in the frame).
export const printUrl = (slug, ref, { embed = false } = {}) => `${PRINT_BASE}/?shop=${encodeURIComponent(slug)}${embed ? "&embed=1" : ""}${ref ? `#ref=${ref}` : ""}`;
// w: 320 | 480 | 800 asks the print system for a smaller copy (cards don't need the full photo).
export const photoUrl = (u, w) => (u && u.startsWith("/") ? PRINT_BASE + u + (w ? `?w=${w}` : "") : u);
export const logoUrl = (u) => (u && u.startsWith("/") ? PRINT_BASE + u : u || null);
export const statusUrl = (code, { embed = false } = {}) => `${PRINT_BASE}/status.html?code=${encodeURIComponent(code)}${embed ? "&embed=1" : ""}`;

// The signed-in user's private print reference (null when signed out).
let refPromise = null;
export function getPrintRef() {
  if (!refPromise) {
    refPromise = supabase.rpc("my_print_ref").then(({ data, error }) => (error ? null : data || null)).catch(() => null);
    refPromise.then((r) => { if (!r) refPromise = null; });
  }
  return refPromise;
}
/** A different customer signed in (or out): look the reference up again. */
export function forgetPrintRef() { refPromise = null; }
export async function listMyPrints(ref) {
  const r = await fetch(PRINT_BASE + "/api/app-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not load your prints");
  return j.orders;
}
/** Offers DocuFast sent to this customer's group in the last 30 days (Notifications page). */
export async function listMyOffers(ref) {
  const r = await fetch(PRINT_BASE + "/api/app-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref, offers: true }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not load offers");
  return (j.offers || []).map((o) => ({ ...o, image: o.image ? PRINT_BASE + o.image : null }));
}
export const directionsUrl = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
export const perPage = (paise) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const km = (k) => (k == null ? "" : k < 0.1 ? "Under 100 m" : k < 1 ? `${Math.round(k * 1000)} m` : `${k} km`);

const hh = (t) => {
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 && h < 24 ? "pm" : "am";
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
};
export const hoursText = (s) => {
  if (!s.hours) return "";
  if (s.openNow === false) return `Closed · opens ${hh(s.hours.open)}`;
  return `Open until ${hh(s.hours.close)}`;
};

// Asks the browser once; resolves null if refused or unavailable.
// The last position is remembered so the list can be sorted by distance straight away next time.
const POS_KEY = "df_last_pos";
export const lastLocation = () => { try { const p = JSON.parse(localStorage.getItem(POS_KEY)); return p && Date.now() - p.at < 6 * 3600000 ? p : null; } catch { return null; } };
export function myLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        try { localStorage.setItem(POS_KEY, JSON.stringify({ ...pos, at: Date.now() })); } catch { /* ignore */ }
        resolve(pos);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
    );
  });
}

// Orders still in progress (for the home-screen live card): code, stage, rider, handover code.
export async function listLivePrints(ref) {
  const r = await fetch(PRINT_BASE + "/api/app-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref, live: true }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not load live orders");
  return j.live || [];
}
