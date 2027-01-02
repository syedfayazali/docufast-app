import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2, Circle, Package, Truck, Home, RotateCcw, Search } from "lucide-react";
import Header from "@/components/Header";
import { supabase } from "@/lib/supabase";
import { TRACK_STEPS, EVENT_LABEL } from "@/lib/tracking";

const when = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const ICON = { billed: Package, in_scan: Package, out_scan: Truck, picked_up: Truck, delivered: Home, returned: RotateCcw };

/** Public delivery tracking. Needs the link we send (bill no. + private key) or the last 4 digits of
 *  the customer's phone. Shows only the status timeline: no address, phone or amount. */
export default function Track() {
  const { code: routeCode } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(routeCode || "");
  const [key, setKey] = useState(params.get("k") || "");
  const [state, setState] = useState({});
  const look = async (c = code, k = key) => {
    if (!c.trim() || k.trim().length < 4) return setState({ need: true });
    setState({ loading: true });
    const { data, error } = await supabase.rpc("track_delivery", { p_code: c.trim(), p_key: k.trim() });
    setState(error ? { error: true } : data ? { row: data } : { none: true });
  };
  useEffect(() => { if (routeCode && params.get("k")) look(routeCode, params.get("k")); }, [routeCode]);

  const row = state.row;
  const events = row?.events || [];
  const last = (k) => [...events].reverse().find((e) => e.event === k);
  const returned = row?.status === "returned";
  const doneIdx = !row ? -1 : row.status === "delivered" ? 3 : row.status === "out" ? 2 : events.some((e) => e.event === "in_scan") || row.status === "pending" ? 1 : 0;

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header />
      <main className="mx-auto max-w-lg px-4 py-6">
        <h1 className="text-2xl font-extrabold text-navy">Track your delivery</h1>
        <p className="mt-1 text-sm text-muted-foreground">Enter the bill number on your label or bill, and the last 4 digits of your mobile number.</p>
        <form onSubmit={(e) => { e.preventDefault(); navigate(`/track/${encodeURIComponent(code.trim())}`, { replace: true }); look(); }} className="mt-4 grid grid-cols-[1fr_110px] gap-2 rounded-2xl bg-white p-3 shadow-card">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Bill no., e.g. DF-0143" className="h-12 rounded-xl border border-border px-3 text-base font-semibold" />
          <input value={key} onChange={(e) => setKey(e.target.value.replace(/\s/g, ""))} placeholder="Last 4 digits" inputMode="numeric" className="h-12 rounded-xl border border-border px-3 text-base font-semibold" />
          <button type="submit" className="col-span-2 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-navy text-base font-bold text-white"><Search className="h-5 w-5" /> Track</button>
        </form>
        {state.loading && <p className="mt-6 text-center text-sm text-muted-foreground">Checking…</p>}
        {state.need && <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Enter the bill number and the last 4 digits of your mobile number.</p>}
        {state.none && <p className="mt-6 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">We couldn't find a delivery with these details. Check the bill number and the last 4 digits, or call 08542-355200.</p>}
        {state.error && <p className="mt-6 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">Could not check right now. Please try again in a minute.</p>}
        {row && (
          <section className="mt-5 rounded-2xl bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Order</p><p className="text-xl font-extrabold text-navy">{row.invoice_number}</p>{row.docket_no && <p className="font-mono text-xs text-muted-foreground">{row.docket_no}</p>}</div>
              <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${row.status === "delivered" ? "bg-emerald-50 text-emerald-700" : returned ? "bg-red-50 text-red-700" : "bg-[#FFF4DC] text-[#9A5B00]"}`}>{row.status === "delivered" ? "Delivered" : returned ? "Returned" : row.status === "out" ? "Out for delivery" : "In progress"}</span>
            </div>
            {row.name && <p className="mt-2 text-sm text-muted-foreground">For {row.name}</p>}
            <ol className="mt-5 space-y-0">
              {TRACK_STEPS.map((s, i) => {
                const done = i <= doneIdx;
                const e = s.key === "billed" ? null : s.key === "out_scan" ? last("picked_up") || last("out_scan") : last(s.key);
                const Icon = done ? CheckCircle2 : Circle;
                return (
                  <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < TRACK_STEPS.length - 1 && <span className={`absolute left-[11px] top-6 h-[calc(100%-16px)] w-0.5 ${i < doneIdx ? "bg-emerald-500" : "bg-border"}`} />}
                    <Icon className={`relative h-6 w-6 shrink-0 ${done ? "text-emerald-600" : "text-border"}`} />
                    <div><p className={`font-bold ${done ? "text-navy" : "text-muted-foreground"}`}>{s.label}</p>
                      <p className="text-xs text-muted-foreground">{s.key === "billed" ? day(row.date) : e ? `${when(e.at)}${s.key === "out_scan" && e.rider ? ` · with ${e.rider}` : ""}` : ""}</p></div>
                  </li>
                );
              })}
            </ol>
            {events.length > 0 && (
              <details className="mt-4 rounded-xl bg-secondary/50 p-3 text-sm">
                <summary className="cursor-pointer font-bold text-navy">Full history</summary>
                <ul className="mt-2 space-y-1.5">{[...events].reverse().map((e, i) => { const I = ICON[e.event] || Package; return <li key={i} className="flex gap-2"><I className="mt-0.5 h-4 w-4 shrink-0 text-navy" /><span><b>{EVENT_LABEL[e.event]}</b><span className="block text-xs text-muted-foreground">{when(e.at)}</span></span></li>; })}</ul>
              </details>
            )}
            <p className="mt-4 text-xs text-muted-foreground">Questions? Call DocuFast India on 08542-355200.</p>
          </section>
        )}
      </main>
    </div>
  );
}
