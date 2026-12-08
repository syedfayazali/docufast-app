// The DocuFast splash (index.html, #df-splash) shows from the very first paint. It stays while the
// app loads and checks the sign-in, then fades out, so opening the app is one smooth screen.
const MIN_MS = 900;   // let the logo finish its entrance even on a fast phone
let hideTimer = null;

export function showSplash() {
  clearTimeout(hideTimer);
  const el = document.getElementById("df-splash");
  if (el) el.classList.remove("gone");
}

export function hideSplash() {
  const el = document.getElementById("df-splash");
  if (!el || el.classList.contains("gone")) return;
  const wait = Math.max(0, MIN_MS - performance.now());
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => el.classList.add("gone"), wait);
}
