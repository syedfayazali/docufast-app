import React, { useState } from "react";
import { t, tf } from "@/lib/i18n";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Check, ChevronDown, Clock, ExternalLink, FileText, PenLine, Building2 } from "lucide-react";
import { splitRequirements, paysAfterReview } from "@/lib/requirements";
import { catLabel } from "@/lib/labels";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { backend } from "@/api/backend";
import { DetailSkeleton } from "@/components/loaders";

const processSteps = [
  "Tell us what you need and upload your documents",
  "We check your documents and help you fill in the application correctly",
  "We guide you to submit it on the official website or at the department, and you pay the official fee there yourself",
  "We keep you updated with the details and reference numbers you share with us",
  "The department decides. We do not issue documents or approve applications",
];

// Legal documents are prepared by us (no department involved), so they get their own steps and wording.
const prepSteps = [
  "Tell us what the document is for and share the details and ID proofs",
  "We draft the document in the correct format and send you a preview to check",
  "We make any corrections you ask for",
  "We print it on stamp paper or bond paper, ready for signing",
  "You sign it with witnesses, and before a notary if attestation is needed",
];
const isPrep = (s) => s?.category === "Legal Documents";

// Translations are made by us from the customer's document (no application to a department).
const translationSteps = [
  "Upload clear photos of both sides of your document",
  "We prepare the English translation on the DocuFast India letterhead",
  "Our team compares every name, number and date with your document, then signs and stamps it",
  "You download the PDF here. Anyone can scan its QR code to check that we issued it",
  "The office you give it to decides whether to accept it. Please ask them first if they need a notary",
];
const isTranslation = (s) => /translation/i.test(s?.name || "");

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

export default function ServiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    backend.entities.Service.get(id)
      .then((s) => setService(s && s.active === false ? null : s))
      .catch(() => setService(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-secondary/40">
        <Header back title={t("Service")} />
        <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
          <DetailSkeleton />
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-screen bg-secondary/40">
        <Header back title={t("Service")} />
        <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
          <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
            <p className="font-heading text-base font-semibold">{t("Service not found")}</p>
            <Link to="/services" className="mt-3 inline-block text-sm font-semibold text-gold">{t("Back to services")}</Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  const gov = service.government_fee || 0;
  const svc = service.service_charge || 0;
  const other = service.other_charges || 0;
  const total = svc + other; // what DocuFast collects; the official fee is paid directly to the department
  const covers = isTranslation(service)
    ? ["English translation of both sides of your card", "A signed and stamped PDF with a QR code", "Corrections if we made a mistake"]
    : isPrep(service)
    ? ["Drafting the document in the correct standard format", "A preview for you to check, and corrections", "Printing on stamp paper or bond paper, ready to sign", "Guidance on witnesses and notary attestation"]
    : ["Checking that your documents are complete and correct", "Help filling in the application and choosing the right options", "Guidance on submitting it and booking an appointment if needed", "Status tracking and updates in this app"];
  const feeNote = isTranslation(service)
    ? t("This is our charge for the translation. A notary, if your office asks for one, is extra.")
    : isPrep(service)
    ? t("The stamp paper value and any notary fee are extra; we tell you the amounts before printing.")
    : gov > 0
    ? t("Official fee: about ₹{gov}. You pay it to the department yourself, not to DocuFast. It may change.", { gov: Number(gov).toLocaleString("en-IN") })
    : t("Any official fee is extra and is paid by you to the department, not to DocuFast. We tell you the exact amount before you pay it.");
  const parts = splitRequirements(service);
  const payLater = paysAfterReview(service);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title={tf(service, "name")} subtitle={[catLabel(service.category), tf(service, "short_description")].filter(Boolean).join(" · ")} />
      <main className="mx-auto max-w-3xl space-y-3 px-4 pb-44 pt-4">
        {/* Price */}
        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <p className="flex items-baseline gap-2"><span className="font-heading text-[30px] font-extrabold leading-none text-navy">₹{total.toLocaleString("en-IN")}</span><span className="text-[12.5px] text-muted-foreground">{t("DocuFast charge")}</span></p>
          {other > 0 && <p className="mt-1 text-[11.5px] text-muted-foreground">{t("Our charge ₹{a} + {b} ₹{c}", { a: svc, b: tf(service, "other_charges_note") || t("other charges"), c: other })}</p>}
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900">{feeNote}</p>
          {payLater && <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-emerald-800">{t("No payment when you apply. We check your documents first, then ask you to pay in the app.")}</p>}
        </section>

        {/* What we do */}
        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <h2 className="font-heading text-[15px] font-extrabold text-navy">{t("What DocuFast does")}</h2>
          <ul className="mt-2 space-y-1.5">
            {covers.map((c) => (
              <li key={c} className="flex gap-2.5 text-[13.5px] text-foreground"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.6} />{t(c)}</li>
            ))}
          </ul>
        </section>

        {/* What you need: documents to upload, details to type, things for the office */}
        {(parts.upload.length + parts.type.length + parts.office.length) > 0 && (
          <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
            {parts.upload.length > 0 && (
              <>
                <h2 className="font-heading text-[15px] font-extrabold text-navy">{t("Documents to upload")}</h2>
                <ul className="mt-2 space-y-1.5">
                  {parts.upload.map((r) => <li key={r.key} className="flex gap-2.5 text-[13.5px] text-foreground"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-navy" />{r.label}</li>)}
                </ul>
                <p className="mt-2 text-[11.5px] text-muted-foreground">{t("Already in My Documents? Pick them in step 2.")}</p>
              </>
            )}
            {parts.type.length > 0 && (
              <div className={parts.upload.length ? "mt-4 border-t border-border pt-3" : ""}>
                <h2 className="font-heading text-[15px] font-extrabold text-navy">{t("Details you type in the form")}</h2>
                <ul className="mt-2 space-y-1.5">
                  {parts.type.map((r) => <li key={r.key} className="flex gap-2.5 text-[13.5px] text-foreground"><PenLine className="mt-0.5 h-4 w-4 shrink-0 text-navy" />{r.label}</li>)}
                </ul>
              </div>
            )}
            {parts.office.length > 0 && (
              <div className={parts.upload.length + parts.type.length ? "mt-4 border-t border-border pt-3" : ""}>
                <h2 className="font-heading text-[15px] font-extrabold text-navy">{t("At the office")}</h2>
                <ul className="mt-2 space-y-1.5">
                  {parts.office.map((r) => <li key={r.key} className="flex gap-2.5 text-[13.5px] text-foreground"><Building2 className="mt-0.5 h-4 w-4 shrink-0 text-navy" />{r.label}</li>)}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Everything else, folded away */}
        <details className="group rounded-2xl border border-border bg-white shadow-card">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 text-[14px] font-bold text-navy">
            {t("More about this service")}
            <ChevronDown className="h-5 w-5 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 border-t border-border px-4 pb-4 pt-3 text-[13px] leading-relaxed">
            <p className="whitespace-pre-line text-muted-foreground">{tf(service, "description") || tf(service, "short_description")}</p>
            {service.eligibility && <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800"><span className="font-semibold">{t("Who can apply?")}</span> {tf(service, "eligibility")}</p>}
            {service.official_url && (
              <a href={service.official_url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2.5 rounded-xl bg-secondary/60 p-3">
                <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <span><span className="block text-[13px] font-semibold text-navy">{t("Official source:")} {hostOf(service.official_url)}</span><span className="block text-xs text-muted-foreground">{t("This is the government website for this service. DocuFast is a private service and is not connected with it. You can always apply there directly.")}</span></span>
              </a>
            )}
            <div>
              <h3 className="font-bold text-navy">{t("Process")}</h3>
              <ol className="mt-2 space-y-2">
                {(isTranslation(service) ? translationSteps : isPrep(service) ? prepSteps : processSteps).map((step, i) => (
                  <li key={i} className="flex gap-2.5"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold/15 text-[11px] font-bold text-[#9A5B00]">{i + 1}</span><span>{t(step)}</span></li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="flex items-center gap-1.5 font-bold text-navy"><Clock className="h-4 w-4" />{t(isPrep(service) || isTranslation(service) ? "How long it takes" : "Our estimate of the time (not official)")}</h3>
              <p className="mt-1 text-muted-foreground">{(service.processing_info ? tf(service, "processing_info") + " " : "") + t(isPrep(service) || isTranslation(service) ? "This is our usual time once we have all your details." : "This is only our estimate. The department decides the real time and we cannot promise a date.")}</p>
            </div>
          </div>
        </details>
      </main>

      {/* Start, always in reach above the tab bar */}
      <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 px-4">
        <button onClick={() => navigate(`/apply/${service.id}`)} className="mx-auto flex h-[52px] w-full max-w-3xl items-center justify-center rounded-[14px] bg-navy text-[15px] font-bold text-white shadow-navy active:scale-[0.98]">
          {t("Start")} · ₹{total.toLocaleString("en-IN")}
        </button>
      </div>
      <BottomNav />
    </div>
  );
}
