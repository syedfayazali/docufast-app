import { useEffect, useRef } from "react";

// While a pop-up is open, the phone's Back button (and the browser's back) closes the pop-up
// instead of leaving the page. Adds one history step when it opens; removes it when it closes.
let depth = 0;
// When a pop-up closes with its own button we step history back ourselves. The browser reports
// that step a moment later as a "back", and it must not close the pop-up that opened in the
// meantime (e.g. a menu's Delete closing the menu and opening "Delete this?" at once) or one
// still open underneath. So those self-made steps are skipped.
let ownBacks = 0;
let ownBacksUntil = 0;
const stepBack = () => {
  ownBacks += 1;
  ownBacksUntil = Date.now() + 1500;
  try { window.history.back(); } catch { ownBacks = Math.max(0, ownBacks - 1); }
};
if (typeof window !== "undefined") {
  // Runs before the pop-ups' own listeners (added later), so they can tell our steps apart.
  window.addEventListener("popstate", (e) => {
    if (ownBacks > 0 && Date.now() < ownBacksUntil) {
      ownBacks -= 1;
      e.dfOwnBack = true;
      // A pop-up opened while that step was on its way, so the step went past its history entry.
      // Put the entry back, so the phone's Back still closes that pop-up instead of leaving the page.
      if (depth > 0 && window.history.state?.dfModal !== depth) {
        try { window.history.pushState({ ...(window.history.state || {}), dfModal: depth }, ""); } catch { /* ignore */ }
      }
    } else ownBacks = 0;
  });
}

export default function useBackClose(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    depth += 1;
    const mine = depth;
    let poppedByBack = false;
    try { window.history.pushState({ ...(window.history.state || {}), dfModal: mine }, ""); } catch { return undefined; }
    const onPop = (e) => {
      if (e.dfOwnBack) return;             // our own step back from a pop-up that just closed
      if (depth !== mine) return;          // a pop-up opened on top of this one handles it
      poppedByBack = true;
      close.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      depth = Math.max(0, depth - 1);
      // Closed with its own button: take our history step back out (only if it is still on top).
      if (!poppedByBack && window.history.state?.dfModal === mine) stepBack();
    };
  }, [open]);
}
