import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Printer, Bike, PackageCheck, Store, CheckCircle2, ChevronUp, ChevronDown, Phone, MapPin, KeyRound, Wallet, Check, ScanLine } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { getPrintRef, listLivePrints, PRINT_BASE, scanPath } from "@/lib/printShops";
import { playTone } from "@/lib/sounds";

// Small live card above the bottom bar while a print order is on its way.
// Tap to open the full view; it goes away once the order is delivered or collected.
const STAGES = {
  printing:       { icon: Printer,      tone: "bg-blue-600",    title: "Printing your order",     step: 0 },
  pay_at_counter: { icon: Wallet,       tone: "bg-amber-500",   title: "Pay at the counter",      step: 0 },
  ready:          { icon: Store,        tone: "bg-emerald-600", title: "Ready to collect",        step: 1 },
  finding_rider:  { icon: Bike,         tone: "bg-blue-600",    title: "Finding a rider",         step: 1 },
  rider_to_shop:  { icon: Bike,         tone: "bg-indigo-600",  title: "Rider going to the shop", step: 1 },
  on_the_way:     { icon: Bike,         tone: "bg-violet-600",  title: "Out for delivery",        step: 2 },
  delivered:      { icon: CheckCircle2, tone: "bg-emerald-600", title: "Delivered",               step: 3 },
  // Scan at the shop
  scan_waiting:   { icon: ScanLine,     tone: "bg-sky-600",     title: "Show your scan code",     step: 0 },
  scan_scanning:  { icon: ScanLine,     tone: "bg-violet-600",  title: "Scanning your papers",    step: 1 },
  scan_choose:    { icon: ScanLine,     tone: "bg-amber-500",   title: "Scan ready: choose & pay", step: 2 },
  scan_counter:   { icon: Wallet,       tone: "bg-amber-500",   title: "Pay for your scan",       step: 2 },
};
const SCAN_STEPS = ["Waiting", "Scanning", "Choose & pay", "Sent"];
const DELIVERY_STEPS = ["Printed", "Picked up", "On the way", "Delivered"];
const PICKUP_STEPS = ["Printing", "Ready", "Collected"];

export default function LiveOrderCard() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const timer = useRef(null);
  const stages = useRef(null);   // last seen stage per order: a tone when one becomes ready / delivered

  useEffect(() => {
    if (!isAuthenticated) { setOrders([]); return; }
    let stop = false;
    const load = async () => {
      try {
        const ref = await getPrintRef();
        if (!ref || stop) return;
        const list = await listLivePrints(ref);
        if (stop) return;
        if (stages.current) {
          const moved = (st) => list.some((x) => x.stage === st && stages.current[x.code] && stages.current[x.code] !== st);
          if (moved("delivered")) playTone("delivered"); else if (moved("ready") || moved("scan_choose")) playTone("printed");
        }
        stages.current = Object.fromEntries(list.map((x) => [x.code, x.stage]));
        setOrders(list);
        // Check often while something is moving, rarely when nothing is.
        if (!stop) timer.current = setTimeout(load, list.length ? 15000 : 60000);
      } catch { if (!stop) timer.current = setTimeout(load, 30000); }
    };
    load();
    const onVis = () => { if (document.visibilityState === "visible") { clearTimeout(timer.current); load(); } };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearTimeout(timer.current); document.removeEventListener("visibilitychange", onVis); };
  }, [isAuthenticated]);

  if (!orders.length) return null;
  const o = orders[Math.min(idx, orders.length - 1)];
  const s = STAGES[o.stage] || STAGES.printing;
  const Icon = s.icon;
  const d = o.delivery;
  const eta = d && o.stage === "on_the_way" && d.etaMin != null ? `${d.etaMin} min` : null;
  const isScan = o.kind === "scan";
  const sub = isScan ? [o.code, o.pages ? `${o.pages} page${o.pages === 1 ? "" : "s"}` : null, o.shop].filter(Boolean).join(" · ")
    : [eta ? `Arriving in ${eta}` : null, o.shop].filter(Boolean).join(" · ");
  const steps = isScan ? SCAN_STEPS : d ? DELIVERY_STEPS : PICKUP_STEPS;
  const step = isScan ? s.step : d ? s.step : (o.stage === "ready" ? 1 : 0);

  return (
    <div className="fixed inset-x-0 z-40 px-3 pointer-events-none" style={{ bottom: "calc(72px + env(safe-area-inset-bottom, 0px))" }}>
      <div className="mx-auto max-w-md pointer-events-auto rounded-2xl bg-white shadow-[0_8px_30px_rgba(0,0,0,.18)] ring-1 ring-black/5 overflow-hidden">
        {/* collapsed bar (always visible) */}
        <button onClick={() => setOpen((v) => !v)} className="w-full flex items-center gap-3 p-3 text-left" aria-expanded={open}>
          <span className={`relative grid place-items-center w-10 h-10 rounded-xl text-white ${s.tone}`}>
            <Icon className="w-5 h-5" />
            {o.stage !== "delivered" && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white animate-pulse" />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-[15px] text-slate-900 truncate">{s.title}{o.isTest ? " · test" : ""}</span>
            <span className="block text-xs text-slate-500 truncate">{sub || `Order ${o.code}`}</span>
          </span>
          {d?.otp && o.stage !== "delivered" && !open && (
            <span className="shrink-0 rounded-lg bg-slate-900 text-white text-xs font-bold tracking-[.2em] px-2 py-1">{d.otp}</span>
          )}
          {open ? <ChevronDown className="w-5 h-5 text-slate-400" /> : <ChevronUp className="w-5 h-5 text-slate-400" />}
        </button>

        {/* expanded details */}
        {open && (
          <div className="px-4 pb-4 space-y-4 border-t border-slate-100 pt-3">
            <ol className="flex items-center">
              {steps.map((label, i) => (
                <li key={label} className="flex-1 flex flex-col items-center relative">
                  {i > 0 && <span className={`absolute top-2 right-1/2 w-full h-0.5 ${i <= step ? "bg-emerald-500" : "bg-slate-200"}`} />}
                  <span className={`relative z-10 w-4 h-4 rounded-full ${i < step ? "bg-emerald-500" : i === step ? "bg-emerald-500 ring-4 ring-emerald-100" : "bg-slate-200"}`} />
                  <span className={`mt-1 text-[11px] ${i <= step ? "text-slate-800 font-medium" : "text-slate-400"}`}>{label}</span>
                </li>
              ))}
            </ol>

            {d?.otp && o.stage !== "delivered" && (
              <div className="rounded-xl bg-slate-900 text-white p-3 flex items-center gap-3">
                <KeyRound className="w-5 h-5 text-amber-300" />
                <div className="flex-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-300">Delivery code</div>
                  <div className="text-xs text-slate-300">Tell this to the rider at your door</div>
                </div>
                <div className="text-2xl font-extrabold tracking-[.3em]">{d.otp}</div>
              </div>
            )}

            {d?.executive && o.stage !== "delivered" && (
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <RiderPhoto exec={d.executive} />
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm text-slate-900 truncate">{d.executive.name}</div>
                  <div className="text-xs text-slate-500 truncate">{[d.executive.model, d.executive.vehicle].filter(Boolean).join(" · ") || "Delivery partner"}{eta ? ` · ${eta} away` : ""}</div>
                  {d.executive.checked && <div className="text-[11px] font-medium text-emerald-700">Checked by DocuFast</div>}
                </div>
                {d.executive.phone && (
                  <a href={`tel:${d.executive.phone}`} className="grid place-items-center w-10 h-10 rounded-full bg-emerald-600 text-white" aria-label="Call rider"><Phone className="w-4 h-4" /></a>
                )}
              </div>
            )}

            {o.stage === "ready" && <p className="text-sm text-slate-600 flex items-center gap-2"><PackageCheck className="w-4 h-4 text-emerald-600" />Show code <b>{o.code}</b> at {o.shop}.</p>}
            {o.stage === "pay_at_counter" && <p className="text-sm text-slate-600">Pay at {o.shop} and show code <b>{o.code}</b>. Printing starts after you pay.</p>}
            {o.stage === "scan_waiting" && <p className="text-sm text-slate-600">Show code <b>{o.code}</b> at the counter of {o.shop}. Your pages come here as the shop scans them.</p>}
            {o.stage === "scan_scanning" && <p className="text-sm text-slate-600">{o.busy ? "The shop is scanning a page now." : "The shop is scanning your papers."} Delete any page that isn't clear.</p>}
            {o.stage === "scan_choose" && <p className="text-sm text-slate-600">The shop finished. Pick PDF or photos and pay to get the file.</p>}
            {o.stage === "scan_counter" && <p className="text-sm text-slate-600">Pay at {o.shop} and show code <b>{o.code}</b>. The file comes to you once the shop confirms.</p>}

            <div className="flex gap-2">
              <button onClick={() => navigate(isScan ? scanPath(o) : `/print/track/${encodeURIComponent(o.code)}`)} className="flex-1 h-11 rounded-xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2">
                {isScan ? <ScanLine className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}{isScan ? (o.stage === "scan_choose" ? "Choose & pay" : "See pages live") : d ? "Track on map" : "Order details"}
              </button>
              {orders.length > 1 && (
                <button onClick={() => setIdx((idx + 1) % orders.length)} className="h-11 px-3 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium">
                  Next ({(idx % orders.length) + 1}/{orders.length})
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// The rider's selfie beside their name (their first letter until they add one, or if it can't load).
function RiderPhoto({ exec }) {
  const [broken, setBroken] = useState(false);
  const src = exec.photo && !broken ? (exec.photo.startsWith("/") ? PRINT_BASE + exec.photo : exec.photo) : null;
  return (
    <span className="relative shrink-0">
      {src
        ? <img src={src} alt="" onError={() => setBroken(true)} className="w-12 h-12 rounded-full object-cover ring-2 ring-amber-400" />
        : <span className="grid place-items-center w-12 h-12 rounded-full bg-violet-100 text-violet-700 font-bold">{(exec.name || "R")[0]}</span>}
      {exec.checked && <span className="absolute -right-0.5 -bottom-0.5 grid place-items-center w-5 h-5 rounded-full bg-emerald-600 ring-2 ring-white" aria-label="Checked by DocuFast"><Check className="w-3 h-3 text-white" strokeWidth={3.2} /></span>}
    </span>
  );
}
