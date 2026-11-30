import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { HandoffScreen } from "@/components/loaders";
import { MAIN_HOST, PAY_HOST, handoffUrl, cameFromMain, clearCameFromMain } from "@/lib/handoff";

/*
 * Keeps the whole website on app.docufastindia.com, except the payment page, which runs on
 * docufast-app.vercel.app (the address registered with the payment gateway). Anyone who is
 * already on docufast-app.vercel.app directly, such as the Android app, is not moved anywhere.
 */
export default function HostGate({ children }) {
  const { pathname, search } = useLocation();
  const host = window.location.hostname;
  const isPay = pathname === "/pay";

  let target = null;
  if (host === MAIN_HOST && isPay) target = { host: PAY_HOST, fromMain: true };
  else if (host === PAY_HOST && !isPay && cameFromMain()) target = { host: MAIN_HOST, fromMain: false, back: true };

  useEffect(() => {
    if (!target) return undefined;
    let cancelled = false;
    handoffUrl(target.host, pathname + search, { fromMain: target.fromMain })
      .then((url) => {
        if (cancelled) return;
        if (target.back) clearCameFromMain();
        window.location.replace(url);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [target?.host, pathname, search]); // eslint-disable-line react-hooks/exhaustive-deps

  if (target) {
    return <HandoffScreen back={!!target.back} />;
  }
  return children;
}
