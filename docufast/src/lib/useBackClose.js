import { useEffect, useRef } from "react";

// While a pop-up is open, the phone's Back button (and the browser's back) closes the pop-up
// instead of leaving the page. Adds one history step when it opens; removes it when it closes.
let depth = 0;
export default function useBackClose(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    depth += 1;
    const mine = depth;
    let poppedByBack = false;
    try { window.history.pushState({ ...(window.history.state || {}), dfModal: mine }, ""); } catch { return undefined; }
    const onPop = () => {
      if (depth !== mine) return;          // a pop-up opened on top of this one handles it
      poppedByBack = true;
      close.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      depth = Math.max(0, depth - 1);
      // Closed with its own button: take our history step back out (only if it is still on top).
      if (!poppedByBack && window.history.state?.dfModal === mine) {
        try { window.history.back(); } catch { /* ignore */ }
      }
    };
  }, [open]);
}
