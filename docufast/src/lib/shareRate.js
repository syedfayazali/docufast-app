// "Share DocuFast" and "Rate DocuFast" (testers' feedback, DocuFast app 2.6).
// Share: the phone's own share sheet (every app on the phone) in the Android app 2.6+ and in phone
// browsers; elsewhere our own sheet with WhatsApp, Telegram, SMS, email, Facebook and copy.
// Rate: Google Play's rating card in the app 2.6+. The Play Store page only opens once the app is
// public there (PLAY_LIVE); until then, or when Google doesn't show its card, we ask for feedback instead.
const PLAY_URL = "https://play.google.com/store/apps/details?id=in.docufast.help";

/** Set to true when DocuFast is public on Google Play (production). Before that the store page shows "We're sorry". */
export const PLAY_LIVE = false;

const has = (fn) => { try { return !!window.DFNative && typeof window.DFNative[fn] === "function"; } catch { return false; } };

export const SHARE_SHORT = "DocuFast: passport, PAN, certificates and printing from your phone. No queues, price shown before you pay.";
export const SHARE_TEXT =
  "I use DocuFast for passport, PAN, certificates and printing from my phone. No queues, price shown before you pay.\n" +
  (PLAY_LIVE ? `Android: ${PLAY_URL}\niPhone or computer: https://www.docufastindia.com` : "Get it here: https://www.docufastindia.com");

/** Returns "shared" | "cancelled" | "sheet" (the caller shows ShareAppSheet). */
export async function shareApp() {
  if (has("shareText")) { window.DFNative.shareText(SHARE_TEXT); return "shared"; }
  if (navigator.share) {
    try { await navigator.share({ title: "DocuFast India", text: SHARE_TEXT }); return "shared"; }
    catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
  }
  return "sheet";
}

// The app 2.6 answers requestReview with window.dfNativeEvent({type:'review', shown}).
function nativeReview(tapped) {
  return new Promise((resolve) => {
    const prev = window.dfNativeEvent;
    let done = false;
    const finish = (shown) => { if (done) return; done = true; window.dfNativeEvent = prev; resolve(shown); };
    window.dfNativeEvent = (msg) => { if (msg && msg.type === "review") finish(!!msg.shown); else if (prev) prev(msg); };
    setTimeout(() => finish(true), 20000);  // no answer: assume Google handled it
    try { window.DFNative.requestReview(tapped); } catch { finish(false); }
  });
}

/**
 * From the "Rate DocuFast" button. Resolves to "rated" (Google's card showed), "store" (Play page opened)
 * or "feedback" (the caller sends the customer to Send feedback).
 */
export async function rateApp() {
  if (has("requestReview")) {
    if (await nativeReview(true)) return "rated";
  }
  if (PLAY_LIVE) {
    if (has("openStore")) window.DFNative.openStore(); else window.open(PLAY_URL, "_blank", "noopener");
    return "store";
  }
  return "feedback";
}

// The quiet ask: once, after a customer's first finished order, and never more than every 60 days.
// Google decides whether its card actually shows; nothing appears in a browser or older app.
const ASKED = "df_review_asked_at";
export function maybeAskForReview() {
  if (!has("requestReview")) return;
  try {
    const last = Number(localStorage.getItem(ASKED) || 0);
    if (Date.now() - last < 60 * 864e5) return;
    localStorage.setItem(ASKED, String(Date.now()));
  } catch { return; }
  setTimeout(() => { nativeReview(false); }, 1500);
}
