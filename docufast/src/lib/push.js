// Phone notifications (web push) helpers for the browser / installed app.
import { supabase } from "@/lib/supabase";

// Inside the DocuFast Android app (2.1+) the app shows its own DocuFast notifications (src/lib/native.js).
// Browser notifications are never used there: Android would show them as coming from Chrome.
const inDocuFastApp = () => { try { return !!window.DFNative && typeof window.DFNative.customerPush === "function"; } catch { return false; } };

export const pushSupported = () =>
  typeof window !== "undefined" && !inDocuFastApp() && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const b64ToBytes = (s) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

async function token() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || "";
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) || (await navigator.serviceWorker.register("/sw.js"));
}

/** "on" | "off" | "blocked" | "unsupported" */
export async function pushState() {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = reg && (await reg.pushManager.getSubscription());
    return sub && Notification.permission === "granted" ? "on" : "off";
  } catch {
    return "off";
  }
}

export async function enablePush() {
  if (!pushSupported()) throw new Error("This phone or browser does not support notifications.");
  const res = await fetch("/api/push-subscribe");
  const cfg = await res.json().catch(() => ({}));
  if (!cfg.enabled || !cfg.publicKey) throw new Error("Notifications are not switched on for this site yet.");

  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Permission was not given. You can allow notifications in your phone's settings.");

  const reg = await registration();
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.publicKey) }));

  const save = await fetch("/api/push-subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  if (!save.ok) throw new Error("Could not save. Please log in again and retry.");
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  await fetch("/api/push-subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
    body: JSON.stringify({ remove: true, endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Admin side: ask the server to notify the customer. Never blocks or breaks the app. */
export async function pushNotify(type, id) {
  try {
    await fetch("/api/push-send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ type, id }),
    });
  } catch {
    /* ignore */
  }
}

/**
 * Called once the customer is signed in: switches alerts on without any extra button.
 * - Permission already given (e.g. allowed on first open): quietly links this phone to this account.
 * - Not asked yet: asks once per account on this phone (the app's own Android permission prompt).
 * - Refused: does nothing (they can still allow it in Profile or the phone's settings).
 */
let autoDone = null;
export async function autoEnablePush(userId) {
  if (!userId || autoDone === userId || !pushSupported()) return;
  autoDone = userId;
  try {
    if (Notification.permission === "denied") return;
    const key = "df_push_asked_" + userId;
    if (Notification.permission === "default") {
      try { if (localStorage.getItem(key) === "1") return; localStorage.setItem(key, "1"); } catch { /* ignore */ }
    }
    await enablePush();
  } catch {
    /* never bother the customer with an error here */
  }
}
