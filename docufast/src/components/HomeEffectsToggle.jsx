import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { t } from "@/lib/i18n";
import { effectsOnHere, setEffectsHere } from "@/lib/homeLook";

// Profile: the customer's own switch for the festival and season looks on Home (this phone only).
export default function HomeEffectsToggle({ className = "" }) {
  const [on, setOn] = useState(effectsOnHere);
  const flip = () => { setEffectsHere(!on); setOn(!on); };
  return (
    <div className={`rounded-2xl border border-border bg-white p-4 shadow-card ${className}`}>
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold"><Sparkles className="h-5 w-5" /></div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-foreground">{t("Home screen effects")}</p>
          <p className="text-xs text-muted-foreground">{t("Festival and weather looks behind the Home header")}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={t("Home screen effects")} onClick={flip}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-navy" : "bg-slate-300"}`}>
          <span style={{ backgroundColor: "#ffffff" }} className={`absolute top-1 h-5 w-5 rounded-full shadow transition-all ${on ? "left-6" : "left-1"}`} />
        </button>
      </div>
    </div>
  );
}
