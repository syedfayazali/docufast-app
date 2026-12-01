import { supabase } from "@/lib/supabase";

// "Print near you": partnered print shops come from the DocuFast print system (print.docufastindia.com).
export const PRINT_BASE = (import.meta.env.VITE_PRINT_BASE || "https://print.docufastindia.com").replace(/\/$/, "");

async function getJson(path) {
  const r = await fetch(PRINT_BASE + path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not load shops");
  return j;
}
export const listShops = (pos) => getJson("/api/nearby" + (pos ? `?lat=${pos.lat.toFixed(4)}&lng=${pos.lng.toFixed(4)}` : "")).then((j) => j.shops);
export const getShop = (slug) => getJson("/api/nearby/" + encodeURIComponent(slug));

// The ref (from my_print_ref) goes in the #hash so it is never sent to a server in the URL.
export const printUrl = (slug, ref) => `${PRINT_BASE}/?shop=${encodeURIComponent(slug)}${ref ? `#ref=${ref}` : ""}`;
export const photoUrl = (u) => (u && u.startsWith("/") ? PRINT_BASE + u : u);
export const statusUrl = (code) => `${PRINT_BASE}/status.html?code=${encodeURIComponent(code)}`;

// The signed-in user's private print reference (null when signed out).
let refPromise = null;
export function getPrintRef() {
  if (!refPromise) {
    refPromise = supabase.rpc("my_print_ref").then(({ data, error }) => (error ? null : data || null)).catch(() => null);
    refPromise.then((r) => { if (!r) refPromise = null; });
  }
  return refPromise;
}
export async function listMyPrints(ref) {
  const r = await fetch(PRINT_BASE + "/api/app-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not load your prints");
  return j.orders;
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
export function myLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  });
}
