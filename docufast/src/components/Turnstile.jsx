import React from "react";

// Cloudflare Turnstile: a free bot check. Most people see nothing (or a tick); only suspicious
// visitors get a small challenge. Off until VITE_TURNSTILE_SITE_KEY is set in Vercel, so nothing
// changes before the keys are added. The matching secret goes in Supabase (Auth → Bot protection).
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading = null;
function loadScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SRC; s.async = true; s.defer = true;
      s.onload = () => resolve(window.turnstile);
      s.onerror = () => { loading = null; reject(new Error("bot check did not load")); };
      document.head.append(s);
    });
  }
  return loading;
}

/**
 * const bot = useTurnstile();  <bot.Widget />  … await bot.token()  … bot.reset() after each try.
 * token() is "" when the check is switched off, so callers can always pass it along.
 */
export function useTurnstile() {
  const id = React.useRef(null);
  const tok = React.useRef("");
  const waiters = React.useRef([]);
  const done = (t) => { tok.current = t; waiters.current.splice(0).forEach((w) => w(t)); };

  // The widget draws itself into whichever box is on screen (the page may swap forms, e.g. sign-up → code).
  const attach = React.useCallback((el) => {
    if (!el) { try { if (id.current != null) window.turnstile?.remove(id.current); } catch { /* gone */ } id.current = null; tok.current = ""; return; }
    loadScript().then((ts) => {
      if (!el.isConnected) return;
      id.current = ts.render(el, {
        sitekey: TURNSTILE_SITE_KEY,
        appearance: "interaction-only",       // invisible unless a challenge is needed
        theme: "light",
        callback: done,
        "expired-callback": () => { tok.current = ""; },
        "error-callback": () => done(""),
      });
    }).catch(() => done(""));
  }, []);

  /** The token, or "" when the check is off or could not run (then the server decides). */
  const token = React.useCallback(() => {
    if (!TURNSTILE_SITE_KEY) return Promise.resolve("");
    if (tok.current) return Promise.resolve(tok.current);
    return new Promise((resolve) => { waiters.current.push(resolve); setTimeout(() => resolve(tok.current), 15000); });
  }, []);

  /** A token works once: get a fresh one for the next try. */
  const reset = React.useCallback(() => {
    tok.current = "";
    try { if (id.current != null) window.turnstile?.reset(id.current); } catch { /* not loaded */ }
  }, []);

  const Widget = React.useCallback(() => (TURNSTILE_SITE_KEY ? <div ref={attach} className="flex justify-center" /> : null), [attach]);
  return { Widget, token, reset };
}
