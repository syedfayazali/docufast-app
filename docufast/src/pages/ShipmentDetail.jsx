import React, { useEffect, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { Check, Copy, ExternalLink, Lock, Share2, Store } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { ErrorState, ListRowSkeleton, TimelineSkeleton, ButtonLoader, PaymentProcessing } from "@/components/loaders";
import { backend } from "@/api/backend";
import { STATUS_STYLE, statusText, serviceLabel, SERVICES, ZONES, FLOW, inr, kg, when, OFFICE, INDIA_POST_SITE, shipmentsApi, payAndVerify } from "@/lib/delivery";

export default function ShipmentDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [s, setS] = useState(null);
  const [events, setEvents] = useState([]);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [payError, setPayError] = useState("");

  const load = () =>
    Promise.all([
      backend.entities.Shipment.get(id),
      backend.entities.ShipmentEvent.filter({ shipment_id: id }, "-created_date", 100),
    ]).then(([row, evs]) => { setS(row); setEvents(evs); setFailed(false); }).catch(() => setFailed(true));

  useEffect(() => {
    load();
    const o1 = backend.entities.Shipment.subscribe((e) => e.id === id && load());
    const o2 = backend.entities.ShipmentEvent.subscribe((e) => e.data?.shipment_id === id && load());
    return () => { o1 && o1(); o2 && o2(); };
  }, [id]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(s.tracking_number || s.reference); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };
  const share = async () => {
    const text = `${serviceLabel(s.service)} ${s.tracking_number ? `· India Post no. ${s.tracking_number}` : `· ${s.reference}`} · ${statusText(s.status)}`;
    try { if (navigator.share) await navigator.share({ title: "My DocuFast shipment", text }); else await navigator.clipboard.writeText(text); } catch { /* cancelled */ }
  };
  const payNow = async (action) => {
    setPaying(true);
    setPayError("");
    try {
      const checkout = await shipmentsApi({ action, shipment_id: s.id });
      await payAndVerify(checkout, { description: `${serviceLabel(s.service)} · ${s.reference}`, onConfirming: setConfirming });
      await load();
    } catch (e) {
      setPayError(e.message);
    } finally {
      setPaying(false);
    }
  };

  if (failed) {
    return (
      <div className="min-h-screen bg-secondary/40"><Header title="Tracking" />
        <main className="mx-auto max-w-xl px-4 pt-4"><ErrorState title="Shipment not found" description="It may have been removed, or the link is wrong." onRetry={load} /></main><BottomNav />
      </div>
    );
  }
  if (!s) {
    return (
      <div className="min-h-screen bg-secondary/40"><Header title="Tracking" />
        <main className="mx-auto max-w-xl space-y-3 px-4 pt-4"><ListRowSkeleton /><TimelineSkeleton /></main><BottomNav />
      </div>
    );
  }

  const reached = new Set(events.map((e) => e.status));
  const ahead = FLOW.filter((st) => !reached.has(st) && FLOW.indexOf(st) > FLOW.indexOf(s.status === "Top-up due" ? "Received" : s.status));

  return (
    <div className="min-h-screen bg-secondary/40">
      <PaymentProcessing open={confirming} />
      <Header title="Tracking" />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        {params.get("new") && s.payment_status === "Paid" && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="flex items-center gap-2 font-bold"><Check className="h-4 w-4" /> Paid {inr(s.total_inr)} · booking confirmed</p>
            <p className="mt-1 flex gap-2 text-xs"><Store className="mt-0.5 h-4 w-4 shrink-0" /> Bring your parcel to the {OFFICE}. Show booking {s.reference}.</p>
          </div>
        )}

        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{s.tracking_number ? "India Post article no." : "Booking"}</p>
              <p className="font-heading text-lg font-extrabold tracking-wide text-navy">{s.tracking_number || s.reference}</p>
              <p className="text-xs text-muted-foreground">{serviceLabel(s.service)} · {SERVICES[s.service]?.carrier}</p>
            </div>
            <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[s.status] || ""}`}>{statusText(s.status)}</span>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={copy} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border text-xs font-semibold">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy"}</button>
            <button onClick={share} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border text-xs font-semibold"><Share2 className="h-4 w-4" />Share</button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
            <div><p className="text-muted-foreground">From</p><p className="mt-0.5 font-semibold">{s.sender_name}</p></div>
            <div><p className="text-muted-foreground">To</p><p className="mt-0.5 font-semibold">{s.receiver_name}, {s.receiver_pin}</p></div>
          </div>
        </section>

        {s.status === "Pending payment" && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-bold text-amber-900">Payment not completed</p>
            <p className="mt-1 text-xs text-amber-900">Pay {inr(s.total_inr)} to confirm this booking.</p>
            <button disabled={paying} onClick={() => payNow("pay-booking")} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gold text-sm font-bold text-navy disabled:opacity-60">
              {paying ? <ButtonLoader>Opening payment…</ButtonLoader> : <><Lock className="h-4 w-4" /> Pay {inr(s.total_inr)}</>}
            </button>
          </section>
        )}
        {s.status === "Top-up due" && (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-bold text-red-800">Extra postage needed: {inr(s.topup_inr)}</p>
            <p className="mt-1 text-xs text-red-800">Your parcel weighed {kg(s.real_weight_g)}, which is in a higher India Post slab. Pay the difference and we will send it right away.</p>
            <button disabled={paying} onClick={() => payNow("pay-topup")} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gold text-sm font-bold text-navy disabled:opacity-60">
              {paying ? <ButtonLoader>Opening payment…</ButtonLoader> : <><Lock className="h-4 w-4" /> Pay {inr(s.topup_inr)}</>}
            </button>
          </section>
        )}
        {payError && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{payError}</p>}

        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <h2 className="mb-3 font-heading text-sm font-bold">Shipment updates</h2>
          <ol>
            {[...ahead].reverse().map((st) => (
              <li key={st} className="flex gap-3">
                <span className="flex flex-col items-center"><span className="h-4 w-4 rounded-full border-2 border-border bg-white" /><span className="my-1 w-0.5 flex-1 bg-border" /></span>
                <span className="pb-4 text-sm text-muted-foreground">{st}</span>
              </li>
            ))}
            {events.map((e, i) => (
              <li key={e.id} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full ${i === 0 ? "bg-gold ring-4 ring-amber-100" : "bg-navy"}`}>{i > 0 && <Check className="h-2.5 w-2.5 text-white" strokeWidth={4} />}</span>
                  {i < events.length - 1 && <span className="my-1 w-0.5 flex-1 bg-border" />}
                </span>
                <span className="flex-1 pb-4">
                  <span className="flex justify-between gap-2"><span className="text-sm font-bold">{statusText(e.status)}</span><span className="whitespace-nowrap text-[11px] text-muted-foreground">{when(e.created_date)}</span></span>
                  {(e.place || e.message) && <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{[e.place, e.message].filter(Boolean).join(" · ")}</span>}
                </span>
              </li>
            ))}
          </ol>
          {s.tracking_number && (
            <a href={INDIA_POST_SITE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-gold">
              Check it on India Post's website <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-white p-4 text-sm shadow-card">
          <h2 className="mb-2 font-heading text-sm font-bold">Receipt</h2>
          <div className="flex justify-between py-1"><span className="text-muted-foreground">India Post postage ({ZONES[s.zone]})</span><span>{inr(s.postage_inr)}</span></div>
          <div className="flex justify-between py-1"><span className="text-muted-foreground">DocuFast fee</span><span>{inr(s.fee_inr)}</span></div>
          <div className="flex justify-between border-t border-border pt-2 font-bold text-navy"><span>Paid</span><span>{s.payment_status === "Paid" ? inr(s.total_inr) : "—"}</span></div>
          <p className="mt-2 text-[11px] text-muted-foreground">Weight declared {kg(s.declared_weight_g)}{s.real_weight_g ? ` · weighed ${kg(s.real_weight_g)}` : ""} · {s.contents}</p>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {serviceLabel(s.service)} is sent {SERVICES[s.service]?.carrier}. DocuFast books your item with India Post and is not India Post itself. This receipt is not a tax invoice.
          </p>
        </section>

        <Link to="/shipments" className="block text-center text-xs font-semibold text-gold">All my shipments</Link>
      </main>
      <BottomNav />
    </div>
  );
}
