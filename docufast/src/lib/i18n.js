import { useSyncExternalStore } from "react";
import TE from "@/lib/lang/te";

// App language: English (default) or Telugu. Chosen by the customer, remembered on this device.
// Text is written in English in the code; t("…") swaps in the Telugu line when Telugu is on.
// A line with no Telugu yet simply stays in English, so nothing ever shows blank.
const KEY = "df_lang";
// Telugu is built but on hold: while false the app stays in English and the switch is hidden.
export const TELUGU_ENABLED = false;
const DICTS = { te: TE };
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "te", label: "తెలుగు" },
];

const read = () => {
  if (!TELUGU_ENABLED) return "en";
  try { return localStorage.getItem(KEY) === "te" ? "te" : "en"; } catch { return "en"; }
};
let current = read();
const listeners = new Set();
const apply = () => { try { document.documentElement.lang = current; } catch { /* ignore */ } };
apply();

export const getLang = () => current;
export function setLang(code) {
  current = TELUGU_ENABLED && code === "te" ? "te" : "en";
  try { localStorage.setItem(KEY, current); } catch { /* ignore */ }
  apply();
  listeners.forEach((fn) => fn());
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Translate one English line. {name} placeholders are filled from vars. */
export function t(text, vars) {
  let out = (current !== "en" && DICTS[current]?.[text]) || text;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return out;
}

/** A service (or category) field in the chosen language: e.g. tf(service, "name") reads name_te in Telugu. */
export const tf = (row, field) => (current !== "en" && row?.[`${field}_${current}`]) || row?.[field] || "";

/** Re-render this component when the language changes. Returns { lang, t, tf, setLang }. */
export function useLang() {
  const lang = useSyncExternalStore(subscribe, getLang, getLang);
  return { lang, t, tf, setLang };
}
