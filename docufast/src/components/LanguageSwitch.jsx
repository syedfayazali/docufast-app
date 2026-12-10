import React from "react";
import { Languages } from "lucide-react";
import { LANGUAGES, useLang, TELUGU_ENABLED } from "@/lib/i18n";

// English / తెలుగు switch. The whole app redraws in the chosen language.
export default function LanguageSwitch({ className = "", dark = false }) {
  const { lang, setLang, t } = useLang();
  if (!TELUGU_ENABLED) return null;
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <Languages className={`h-5 w-5 shrink-0 ${dark ? "text-gold" : "text-navy"}`} />
      <span className={`flex-1 text-sm font-medium ${dark ? "text-white" : "text-foreground"}`}>{t("Language")}</span>
      <div role="radiogroup" aria-label={t("Language")} className={`flex rounded-xl p-1 ${dark ? "bg-white/10" : "bg-secondary"}`}>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            role="radio"
            aria-checked={lang === l.code}
            onClick={() => setLang(l.code)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              lang === l.code ? "bg-gold text-navy" : dark ? "text-white/80" : "text-muted-foreground"}`}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
