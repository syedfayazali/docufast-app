import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Printer, FileCheck2, PackageSearch, MessageCircle } from "lucide-react";
import { t } from "@/lib/i18n";

// First-run tour: once per phone after sign-in (Home), again from Profile > App tour (/home?tour=1).
const KEY = "df_app_tour_done";
const STEPS = [
  { icon: Printer, title: "Print from your phone", body: "Pick a DocuFast shop near you, upload your file and pay. Collect it at the shop or get it delivered." },
  { icon: FileCheck2, title: "Documents done for you", body: "Certificates, ID cards and applications. You see our fee before you pay, and we tell you what to bring." },
  { icon: PackageSearch, title: "Track every order", body: "All your prints, applications and parcels are in Orders. We notify you at each step." },
  { icon: MessageCircle, title: "WhatsApp works too", body: "Send \"Hi\" to +91 83740 26022 to order prints on WhatsApp. Same shops, same prices." },
];
const seen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };

export default function AppTour({ enabled }) {
  const location = useLocation();
  const navigate = useNavigate();
  const asked = new URLSearchParams(location.search).get("tour") === "1";
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const x0 = useRef(null);

  useEffect(() => {
    if (asked) { setI(0); setOpen(true); navigate("/home", { replace: true }); return; }
    if (enabled && !seen()) { const h = setTimeout(() => { setI(0); setOpen(true); }, 700); return () => clearTimeout(h); }
  }, [asked, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { setOpen(false); try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } };
  // The phone's Back button closes the tour (see NativeBack).
  useEffect(() => { window.__dfTour = open ? { close } : null; return () => { window.__dfTour = null; }; }, [open]);
  if (!open) return null;

  const last = i === STEPS.length - 1;
  const { icon: Icon, title, body } = STEPS[i];
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-navy/60 p-5" role="dialog" aria-modal="true" aria-labelledby="dfTourTitle"
      onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; x0.current = null;
        if (dx < -50 && !last) setI(i + 1); else if (dx > 50 && i > 0) setI(i - 1); }}>
      <div className="relative w-full max-w-sm animate-in fade-in slide-in-from-bottom-4 rounded-3xl bg-white px-6 pb-6 pt-9 text-center shadow-2xl">
        <button onClick={close} className={`absolute right-4 top-3 p-1.5 text-sm font-semibold text-muted-foreground ${last ? "invisible" : ""}`}>{t("Skip")}</button>
        <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-3xl text-gold" style={{ background: "linear-gradient(135deg,#0B2559,#1E4FA8)" }}>
          <Icon className="h-10 w-10" strokeWidth={1.7} />
        </div>
        <h3 id="dfTourTitle" className="font-heading text-xl font-bold text-navy">{t(title)}</h3>
        <p className="mx-auto mt-2 min-h-[68px] text-[15px] leading-relaxed text-muted-foreground">{t(body)}</p>
        <div className="my-5 flex justify-center gap-1.5">
          {STEPS.map((_, k) => <i key={k} className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-navy" : "w-2 bg-slate-200"}`} />)}
        </div>
        <button onClick={() => (last ? close() : setI(i + 1))} className="h-12 w-full rounded-xl bg-navy text-base font-semibold text-white">
          {last ? t("Get started") : t("Next")}
        </button>
      </div>
    </div>
  );
}
