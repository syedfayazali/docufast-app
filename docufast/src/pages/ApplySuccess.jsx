import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, ArrowRight, Home } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";

export default function ApplySuccess() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const ref = state?.ref || "";
  const check = !!state?.check; // high-value service: our team checks first, payment comes later
  const service = state?.service || "your service";

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back="/home" title="Submitted" />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        <div className="rounded-2xl border border-border bg-white p-8 text-center shadow-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-heading text-xl font-bold text-navy">Submitted to DocuFast</h1>
          <p className="mt-2 text-sm text-muted-foreground">{check
            ? <>DocuFast has received your request for {service}. No payment is needed now: our team checks your documents and details first, then asks you to pay here in the app. We will send you a notification.</>
            : <>DocuFast has received your request for {service}. Our team will check your documents and contact you.</>}</p>
          {ref && <div className="mt-5 rounded-xl bg-navy p-4 text-white">
            <p className="text-xs text-white/70">Your DocuFast Reference</p>
            <p className="mt-1 font-mono text-lg font-bold text-gold">{ref}</p>
          </div>}
          <p className="mt-3 text-[11px] text-muted-foreground">Save this reference number to track your request.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            {!check && (
            <button onClick={() => navigate(state?.id ? `/pay?app=${state.id}` : "/pay")} className="flex items-center justify-center gap-2 rounded-xl bg-gold px-6 py-3 text-sm font-bold text-navy">
              Pay Now <ArrowRight className="h-4 w-4" />
            </button>
            )}
            <button onClick={() => navigate(state?.id ? `/applications/${state.id}` : "/applications")} className="flex items-center justify-center gap-2 rounded-xl border border-border px-6 py-3 text-sm font-semibold text-foreground">
              Track Request <ArrowRight className="h-4 w-4" />
            </button>
            <button onClick={() => navigate("/orders")} className="flex items-center justify-center gap-2 rounded-xl border border-border px-6 py-3 text-sm font-semibold text-foreground">
              <Home className="h-4 w-4" /> Go to My orders
            </button>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}