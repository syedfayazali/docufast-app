import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, MessageSquareText, Star, CheckCircle2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { useAuth } from "@/lib/AuthContext";
import { PRINT_BASE } from "@/lib/printShops";
import BottomNav from "@/components/BottomNav";

// Send feedback: goes to the DocuFast team (the owner reads it on the owner page, with DF Shop, DF Rider
// and WhatsApp feedback). Same option in the WhatsApp bot: send "feedback".
export default function Feedback() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [contact, setContact] = useState(user?.phone || user?.email || "");
  const [state, setState] = useState({ busy: false, done: false, error: "" });

  async function send() {
    if (text.trim().length < 3) { setState({ busy: false, done: false, error: t("Please write a few words first.") }); return; }
    setState({ busy: true, done: false, error: "" });
    try {
      const v = (navigator.userAgent.match(/DocuFastApp\/([\d.]+)/) || [])[1];
      const r = await fetch(PRINT_BASE + "/api/feedback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "customer", message: text.trim(), rating: rating || null, contact: contact.trim() || null,
          name: user?.full_name || null, appVersion: v ? "android " + v : "web" }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || t("Could not send. Please try again."));
      setState({ busy: false, done: true, error: "" }); setText(""); setRating(0);
    } catch (e) {
      setState({ busy: false, done: false, error: e.message === "Failed to fetch" ? t("No internet. Check the connection and try again.") : e.message });
    }
  }

  return (
    <div className="min-h-screen bg-secondary/40 pb-24">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-white px-4 py-3">
        <button onClick={() => navigate(-1)} aria-label={t("Back")} className="rounded-full p-2 hover:bg-secondary"><ArrowLeft className="h-5 w-5 text-navy" /></button>
        <h1 className="font-heading text-lg font-bold text-navy">{t("Send feedback")}</h1>
      </div>
      <main className="mx-auto max-w-xl px-4 pt-5">
        <div className="rounded-2xl border border-border bg-white p-5 shadow-card">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary"><MessageSquareText className="h-5 w-5 text-navy" /></span>
            <div>
              <p className="font-semibold text-foreground">{t("How is DocuFast working for you?")}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{t("Problems, ideas, anything. It goes straight to the DocuFast team.")}</p>
            </div>
          </div>

          {state.done ? (
            <div className="mt-6 flex flex-col items-center py-4 text-center">
              <CheckCircle2 className="h-12 w-12 text-green-600" />
              <p className="mt-3 font-semibold text-foreground">{t("Thank you!")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t("Your feedback reached the DocuFast team.")}</p>
              <button onClick={() => setState({ busy: false, done: false, error: "" })} className="mt-5 text-sm font-semibold text-navy underline">{t("Send more")}</button>
            </div>
          ) : (
            <>
              <div className="mt-5 flex gap-2" role="radiogroup" aria-label={t("Rating")}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} ★`}
                    className={`grid h-11 w-11 place-items-center rounded-xl border ${n <= rating ? "border-amber-300 bg-amber-50" : "border-border bg-white"}`}>
                    <Star className={`h-6 w-6 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
                  </button>
                ))}
              </div>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2000} placeholder={t("Write your feedback…")}
                className="mt-4 w-full resize-y rounded-xl border border-border px-3 py-2.5 text-[15px] outline-none focus:border-navy" />
              <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} placeholder={t("Phone or email (optional)")}
                className="mt-3 w-full rounded-xl border border-border px-3 py-2.5 text-[15px] outline-none focus:border-navy" />
              {state.error && <p className="mt-3 text-sm text-red-600">{state.error}</p>}
              <button onClick={send} disabled={state.busy}
                className="mt-4 h-12 w-full rounded-xl bg-navy font-semibold text-white disabled:opacity-60">{state.busy ? t("Sending…") : t("Send feedback")}</button>
              <p className="mt-3 text-center text-xs text-muted-foreground">{t("On WhatsApp? Send \"feedback\" to our chat.")}</p>
            </>
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
