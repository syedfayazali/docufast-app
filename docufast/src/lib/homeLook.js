import { supabase } from "@/lib/supabase";

export * from "@/lib/homeLookCore";

// ---- owner's dates and switches (cached for the visit) ----
const KEY = "df_home_looks_v1";
export const cachedHomeLooks = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } };
export async function loadHomeLooks() {
  const [looks, set] = await Promise.all([
    supabase.from("home_looks").select("*").order("sort", { ascending: true }),
    supabase.from("home_look_settings").select("*").eq("id", "main").maybeSingle(),
  ]);
  if (looks.error) throw looks.error;
  const out = { rows: looks.data || [], settings: set.data || {} };
  try { sessionStorage.setItem(KEY, JSON.stringify(out)); } catch { /* ignore */ }
  return out;
}
export const clearHomeLooksCache = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } };

// ---- the customer's own switch (Profile › Home screen effects), kept on this phone ----
const MINE = "df_home_effects";
export const effectsOnHere = () => { try { return localStorage.getItem(MINE) !== "off"; } catch { return true; } };
export function setEffectsHere(on) {
  try { localStorage.setItem(MINE, on ? "on" : "off"); } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent("df-home-effects", { detail: on })); } catch { /* ignore */ }
}
