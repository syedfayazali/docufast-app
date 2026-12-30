// "Share DocuFast" and "Rate DocuFast" (testers' feedback, DocuFast app 2.6).
// In the Android app (2.6+) they use the phone's share sheet and Google Play's rating card;
// in a browser, the browser's share or WhatsApp, and the Play Store page.
const PLAY_URL = "https://play.google.com/store/apps/details?id=in.docufast.help";
const has = (fn) => { try { return !!window.DFNative && typeof window.DFNative[fn] === "function"; } catch { return false; } };

export const SHARE_TEXT =
  "I use DocuFast for passport, PAN, certificates and printing from my phone. No queues, price shown before you pay.\n" +
  `Android: ${PLAY_URL}\niPhone or computer: https://www.docufastindia.com`;

export async function shareApp() {
  if (has("shareText")) { window.DFNative.shareText(SHARE_TEXT); return "shared"; }
  if (navigator.share) {
    try { await navigator.share({ title: "DocuFast India", text: SHARE_TEXT }); return "shared"; } catch { return "cancelled"; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(SHARE_TEXT)}`, "_blank", "noopener");
  return "whatsapp";
}

/** From the "Rate DocuFast" button: Google's rating card, or the Play Store page. */
export function rateApp() {
  if (has("requestReview")) { window.DFNative.requestReview(true); return; }
  window.open(PLAY_URL, "_blank", "noopener");
}

// The quiet ask: once, after a customer's first finished order, and never more than every 60 days.
// Google decides whether its card actually shows; nothing appears in a browser.
const ASKED = "df_review_asked_at";
export function maybeAskForReview() {
  if (!has("requestReview")) return;
  try {
    const last = Number(localStorage.getItem(ASKED) || 0);
    if (Date.now() - last < 60 * 864e5) return;
    localStorage.setItem(ASKED, String(Date.now()));
  } catch { return; }
  setTimeout(() => { try { window.DFNative.requestReview(false); } catch { /* old app */ } }, 1500);
}
