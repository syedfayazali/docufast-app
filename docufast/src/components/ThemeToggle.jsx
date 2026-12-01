import React, { useEffect, useState } from "react";
import { getTheme, setTheme } from "@/lib/theme";

// Day/night switch for the header: a sun that slides across and turns into a moon, with stars at night.
export default function ThemeToggle() {
  const [t, setT] = useState(getTheme);
  useEffect(() => {
    const on = (e) => setT(e.detail);
    window.addEventListener("df-theme", on);
    return () => window.removeEventListener("df-theme", on);
  }, []);
  const dark = t === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="df-theme-switch relative mr-1 h-8 w-[58px] shrink-0 overflow-hidden rounded-full outline-none ring-white/60 focus-visible:ring-2"
      data-dark={dark ? "1" : "0"}
    >
      {/* sky */}
      <span className="df-sky absolute inset-0 rounded-full" />
      {/* clouds (day) */}
      <span className="df-cloud absolute left-[30px] top-[15px] h-[9px] w-[18px] rounded-full bg-white/90" />
      <span className="df-cloud absolute left-[38px] top-[11px] h-[9px] w-[11px] rounded-full bg-white/90" />
      {/* stars (night) */}
      <span className="df-star absolute left-[9px] top-[8px] h-[3px] w-[3px] rounded-full bg-white" />
      <span className="df-star absolute left-[16px] top-[19px] h-[2px] w-[2px] rounded-full bg-white" style={{ animationDelay: ".4s" }} />
      <span className="df-star absolute left-[24px] top-[10px] h-[2px] w-[2px] rounded-full bg-white" style={{ animationDelay: ".8s" }} />
      {/* sun / moon knob */}
      <span className="df-knob absolute top-[4px] h-6 w-6 rounded-full">
        <span className="df-crater absolute left-[6px] top-[5px] h-[5px] w-[5px] rounded-full" />
        <span className="df-crater absolute left-[13px] top-[13px] h-[4px] w-[4px] rounded-full" />
      </span>
    </button>
  );
}
