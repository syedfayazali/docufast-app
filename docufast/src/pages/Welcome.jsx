import React from "react";
import { t, tf } from "@/lib/i18n";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Eye, Activity, Headphones, ArrowRight, FileText, Plane, ScrollText } from "lucide-react";
import Logo from "@/components/Logo";
import Footer from "@/components/Footer";
import LanguageSwitch from "@/components/LanguageSwitch";

const trust = [
  { icon: ShieldCheck, label: "No Hidden Charges" },
  { icon: Eye, label: "Transparent Process" },
  { icon: Activity, label: "Order Tracking" },
  { icon: Headphones, label: "Customer Support" },
];

const preview = [
  { icon: FileText, label: "Certificates" },
  { icon: Plane, label: "Passport & ID" },
  { icon: ScrollText, label: "Property Documents" },
];

export default function Welcome() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div className="relative overflow-hidden bg-navy text-white">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gold/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-white/5 blur-2xl" />
        <div className="relative mx-auto flex max-w-5xl flex-col px-4 pb-12 pt-8">
          <div className="flex items-center justify-between gap-3">
            <Logo variant="light" />
          </div>
          <LanguageSwitch dark className="mt-6 max-w-sm rounded-2xl bg-white/5 px-3 py-2" />
          <div className="mt-12 max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-gold">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" /> {t("100% Transparent Pricing")}
            </span>
            <h1 className="mt-4 font-heading text-3xl font-bold leading-tight sm:text-4xl">
              {t("Document Help")}<br />{t("Made Simple & Fast")}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-white/75 sm:text-base">
              {t("Get step-by-step help preparing your documents and applications, with clear pricing and status tracking. We are a private service, not a government office.")}
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={() => navigate("/login")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gold px-6 py-3.5 text-sm font-semibold text-navy shadow-navy transition-transform active:scale-95"
              >
                {t("Get Started")} <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                to="/services"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                {t("Explore Services")}
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-5xl px-4">
        <div className="-mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {trust.map(({ icon: Icon, label }) => (
            <div key={label} className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-white p-4 text-center shadow-card">
              <Icon className="h-6 w-6 text-gold" />
              <span className="text-xs font-semibold text-foreground">{t(label)}</span>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-3xl border border-border bg-secondary/40 p-6">
          <h2 className="font-heading text-lg font-bold text-navy">{t("What we help you with")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("Guided help to prepare your documents and applications correctly. Each service links to the official website.")}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {preview.map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy/5 text-navy">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-sm font-semibold text-foreground">{t(label)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-auto">
        <Footer />
      </div>
    </div>
  );
}