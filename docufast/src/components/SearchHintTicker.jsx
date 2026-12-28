import React, { useEffect, useState } from "react";
import { t } from "@/lib/i18n";

// The moving hint inside the Home search box: "Search “Passport – New (Normal)”", then the next
// category or service slides up every few seconds. It sits over the empty input and lets taps
// through to it. The parent only shows it while the box is empty and not focused.
// Stops while the app is in the background, and never moves when the phone asks for less motion.
const EVERY = 2200; // ms each name stays
const LINE = 22; // px, one line of the hint

const reducedMotion = () => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};

/** True when the phone or browser asks for less motion (follows changes to that setting). */
export function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(reducedMotion);
  useEffect(() => {
    let mq;
    try { mq = window.matchMedia("(prefers-reduced-motion: reduce)"); } catch { return undefined; }
    const on = () => setReduce(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduce;
}

export default function SearchHintTicker({ hints }) {
  const [i, setI] = useState(0);
  const [animate, setAnimate] = useState(true);
  const count = hints.length;

  useEffect(() => {
    if (count < 2) return undefined;
    let timer = null;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => { setAnimate(true); setI((n) => n + 1); }, EVERY);
    };
    const onVis = () => (document.hidden ? clearInterval(timer) : start());
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [count]);

  // The list holds a copy of the first name at the end: after sliding onto it, jump back to the
  // real first one without animation, so the loop looks endless.
  useEffect(() => {
    if (i < count) return undefined;
    const back = setTimeout(() => { setAnimate(false); setI(0); }, 480);
    return () => clearTimeout(back);
  }, [i, count]);

  if (!count) return null;
  const list = count > 1 ? [...hints, hints[0]] : hints;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-nowrap text-[15px] text-muted-foreground">
      <span className="shrink-0">{t("Search")}&nbsp;</span>
      <span className="relative min-w-0 flex-1 overflow-hidden" style={{ height: LINE }}>
        <span
          className="flex flex-col"
          style={{
            transform: `translateY(${-LINE * Math.min(i, count)}px)`,
            transition: animate ? "transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1)" : "none",
          }}
        >
          {list.map((h, k) => (
            <span key={k} className="block truncate font-semibold text-foreground/75" style={{ height: LINE, lineHeight: `${LINE}px` }}>
              “{h}”
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
