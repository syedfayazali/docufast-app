// The DocuFast Android app (2.0+) shows this website in its own screen and adds phone features
// through window.DFNative. Everything here does nothing in a normal browser.
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { SHARE_CACHE } from "@/lib/sharedFiles";
import { getPrintRef, forgetPrintRef } from "@/lib/printShops";

const RETURN_KEY = "df_native_return";

const has = (fn) => {
  try { return typeof window !== "undefined" && !!window.DFNative && typeof window.DFNative[fn] === "function"; } catch { return false; }
};

/** Inside the DocuFast Android app (2.0 or newer)? */
export const isNativeApp = () => has("platform") && has("openAuth");

// The app answers through window.dfNativeEvent({type, ...}).
const listeners = new Set();
export function onNative(fn) { listeners.add(fn); return () => listeners.delete(fn); }
if (typeof window !== "undefined") {
  window.dfNativeEvent = (msg) => { for (const fn of [...listeners]) { try { fn(msg || {}); } catch { /* ignore */ } } };
}

/**
 * "Continue with Google" in the app: Google's page can't open inside the app, so Chrome does it and
 * comes back to /app-auth.html, which hands the result to the app. Resolves once Chrome is open.
 */
export async function nativeGoogleSignIn(returnTo = "/") {
  const state = window.DFNative.newAuthState();
  if (!state) throw new Error("Could not start Google sign-in. Please try again.");
  try { localStorage.setItem(RETURN_KEY, returnTo); } catch { /* ignore */ }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/app-auth.html?state=${state}`, skipBrowserRedirect: true },
  });
  if (error || !data?.url) throw new Error(error?.message || "Could not start Google sign-in. Please try again.");
  window.DFNative.openAuth(data.url);
}

/** Finishes a Google sign-in the app brought back. Errors and "cancelled" go to the page as a DOM event. */
async function finishAuth(msg) {
  if (msg.access_token && msg.refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token: msg.access_token, refresh_token: msg.refresh_token });
    if (error) return authProblem(error.message);
  } else if (msg.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(msg.code);
    if (error) return authProblem(error.message);
  } else {
    return authProblem(msg.cancelled ? null : msg.error || "Google sign-in did not finish. Please try again.");
  }
  let to = "/";
  try { to = localStorage.getItem(RETURN_KEY) || "/"; localStorage.removeItem(RETURN_KEY); } catch { /* ignore */ }
  if (!to.startsWith("/") || to.startsWith("//") || to.includes("\\")) to = "/";
  window.location.replace(to);
}
/** Login / Register: show a Google sign-in problem from the app, and re-enable the button. */
export function useNativeAuthResult(setError, setBusy) {
  useEffect(() => {
    const on = (e) => { setBusy?.(false); if (e.detail?.error) setError?.(e.detail.error); };
    window.addEventListener("df-native-auth", on);
    return () => window.removeEventListener("df-native-auth", on);
  }, [setError, setBusy]);
}
const authProblem = (message) => window.dispatchEvent(new CustomEvent("df-native-auth", { detail: { error: message } }));

/**
 * "Share -> DocuFast" in the app: the app keeps the shared files on the phone and serves them at
 * /__df_shared/<n>; this copies them into the same on-phone cache the website's share target uses,
 * so the print page picks them up exactly as before. Returns how many files were taken.
 */
export async function takeNativeShare() {
  if (!has("sharedFiles")) return 0;
  let list = [];
  try { list = JSON.parse(window.DFNative.sharedFiles() || "[]"); } catch { list = []; }
  if (!list.length || !("caches" in window)) return 0;
  const c = await caches.open(SHARE_CACHE);
  for (const k of await c.keys()) await c.delete(k);
  let n = 0;
  for (const f of list) {
    const r = await fetch(`/__df_shared/${f.i}`, { cache: "no-store" }).catch(() => null);
    if (!r || !r.ok) continue;
    const blob = await r.blob();
    await c.put(`/shared/${n}`, new Response(blob, { headers: { "content-type": f.type || blob.type, "x-name": encodeURIComponent(f.name || `file-${n + 1}`) } }));
    n += 1;
  }
  try { window.DFNative.clearShared(); } catch { /* ignore */ }
  return n;
}

if (typeof window !== "undefined") {
  onNative((msg) => { if (msg.type === "auth") finishAuth(msg); });
}

/**
 * The app's own notifications (2.1+): when a customer is signed in, the app signs this phone up with
 * their private print reference (the same one their print orders carry), so "printed — ready to
 * collect", delivery updates and DocuFast offers arrive as DocuFast notifications. Signing out
 * takes the phone off again. Nothing happens in a normal browser or an older app.
 */
let pushFor = null;
async function syncAppPush(session) {
  if (!has("customerPush")) return;
  const id = session?.user?.id || null;
  if (id === pushFor) return;
  forgetPrintRef();
  if (!id) { pushFor = null; try { window.DFNative.customerPushOff(); } catch { /* ignore */ } return; }
  pushFor = id;
  const ref = await getPrintRef().catch(() => null);
  if (ref && pushFor === id) { try { window.DFNative.customerPush(ref); } catch { /* ignore */ } }
}
if (typeof window !== "undefined" && has("customerPush")) {
  supabase.auth.getSession().then(({ data }) => syncAppPush(data?.session)).catch(() => {});
  supabase.auth.onAuthStateChange((event, session) => {
    // Defer: calling Supabase inside this callback can deadlock.
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") setTimeout(() => syncAppPush(session), 0);
  });
}

/** After a payment: the app closes any bank / UPI window still covering the page (no white screen). */
export function closePayWindow() {
  try { window.DFNative?.closePayWindow?.(); } catch { /* not in the app, or an older app */ }
}
