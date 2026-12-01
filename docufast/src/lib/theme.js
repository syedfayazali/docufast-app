// Light or dark look for the app. Light unless the customer switches to dark; the choice is kept on the phone.
const KEY = "df_theme";

export const getTheme = () => {
  try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch { return "light"; }
};

export function applyTheme(t, { animate = false } = {}) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add("theme-anim");
    setTimeout(() => root.classList.remove("theme-anim"), 450);
  }
  root.classList.toggle("dark", t === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "dark" ? "#0B1220" : "#0A1D4D");
  window.dispatchEvent(new CustomEvent("df-theme", { detail: t }));
}

export function setTheme(t) {
  try { localStorage.setItem(KEY, t); } catch { /* still switch for this visit */ }
  applyTheme(t, { animate: true });
}
