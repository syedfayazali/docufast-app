import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MapPin, Printer, Truck, ScanLine } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { ErrorState, SkeletonList, ListRowSkeleton } from "@/components/loaders";
import { getPrintRef, listMyPrints, scanPath } from "@/lib/printShops";

const STATUS = {
  unpaid: ["Not paid", "bg-slate-100 text-slate-600"],
  counter: ["Pay at counter", "bg-orange-50 text-orange-800"],
  printing: ["Printing", "bg-amber-50 text-amber-800"],
  printed: ["Ready to collect", "bg-emerald-50 text-emerald-700"],
  collected: ["Collected", "bg-slate-100 text-slate-700"],
  refunded: ["Refunded", "bg-slate-100 text-slate-600"],
  expired: ["Expired", "bg-slate-100 text-slate-600"],
};
const DELIVERY = {
  requested: "Delivery booked",
  assigned: "Executive assigned",
  picked_up: "Out for delivery",
  delivered: "Delivered home",
};
// Scans at the shop (Scan tile on the print page, or the WhatsApp bot).
const SCAN = {
  scan_waiting: ["Show code at counter", "bg-sky-50 text-sky-800", "Show code {code} at the counter. The shop starts scanning from there."],
  scan_scanning: ["Scanning", "bg-amber-50 text-amber-800", "Your pages are arriving now. Open to see them live."],
  scan_choose: ["Choose & pay", "bg-orange-50 text-orange-800", "The shop finished. Pick PDF or photos and pay to get the file."],
  scan_counter: ["Pay at counter", "bg-orange-50 text-orange-800", "Show code {code} and pay {amount} at the counter. The file comes here."],
  scan_sent: ["Sent", "bg-emerald-50 text-emerald-700", null],
};
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function ScanCard({ o, compact = false }) {
  const [label, cls, hint] = SCAN[o.status] || SCAN.scan_sent;
  const gone = o.status === "scan_sent" && (!o.filesUntil || new Date(o.filesUntil) < new Date());
  const note = o.status === "scan_sent"
    ? (gone ? `${o.fileName || "Your scan"} · our copy was deleted after 24 hours. The one in My Documents or your downloads stays.` : `${o.fileName || "Your scan"} · download until ${when(o.filesUntil)}`)
    : hint.replace("{code}", o.code).replace("{amount}", inr(o.amount || 0));
  const body = (
    <>
      <span className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><ScanLine className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-heading text-[14.5px] font-extrabold text-navy">Scan · {o.pages ? plural(o.pages, "page") : "no pages yet"}</span>
          <span className="block truncate text-[11.5px] text-muted-foreground">{o.code} · {compact ? when(o.createdAt) : o.shop} · {inr(o.amount || 0)}{["scan_waiting", "scan_scanning"].includes(o.status) ? " so far" : ""}</span>
        </span>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${cls}`}>{label}</span>
      </span>
      <span className={`mt-2 block rounded-lg px-3 py-1.5 text-[11.5px] ${o.status === "scan_sent" ? "text-muted-foreground" : "bg-amber-50 text-amber-900"}`}>{note}</span>
    </>
  );
  const box = "block rounded-2xl border border-border bg-white px-3.5 py-3 shadow-card";
  return gone || !o.shopSlug ? <div className={box}>{body}</div> : <Link to={scanPath(o)} className={box}>{body}</Link>;
}

const inr = (p) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function PrintCard({ o, badge = null, compact = false }) {
  const navigate = useNavigate();
  if (o.kind === "scan") return <ScanCard o={o} compact={compact} />;
            const [label, cls] = o.delivery && DELIVERY[o.delivery] ? [DELIVERY[o.delivery], o.delivery === "delivered" ? "bg-emerald-50 text-emerald-700" : "bg-sky-50 text-sky-800"] : STATUS[o.status] || STATUS.printing;
  if (compact) {
    // One line in My orders (B1 design); the full card is on the tracking page.
    const pages = o.files.reduce((n, f) => n + (Number(f.pages) || 0) * (Number(f.copies) || 1), 0);
    const colour = o.files.some((f) => f.color);
    return (
      <Link to={`/print/track/${encodeURIComponent(o.code)}`} className="block rounded-2xl border border-border bg-white px-3.5 py-3 shadow-card">
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-800"><Printer className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-heading text-[14.5px] font-extrabold text-navy">Print · {pages} page{pages === 1 ? "" : "s"} {colour ? "Colour" : "B/W"}</span>
            <span className="block truncate text-[11.5px] text-muted-foreground">{o.files.map((f) => f.code).join(", ")} · {when(o.createdAt)} · {inr(o.amount)}</span>
          </span>
          <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${cls}`}>{label}</span>
        </span>
        {o.status === "printed" && !o.delivery && (
          <span className="mt-2 block rounded-lg bg-emerald-50 px-3 py-1.5 text-[11.5px] text-emerald-900">Show code{o.files.length > 1 ? "s" : ""} <b>{o.files.map((f) => f.code).join(", ")}</b> at the counter to collect.</span>
        )}
      </Link>
    );
  }
  return (
              <Link to={`/print/track/${encodeURIComponent(o.code)}`} className="block rounded-2xl border border-border bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">{badge}
                    <p className="font-mono text-lg font-bold tracking-wider text-navy">{o.files.map((f) => f.code).join(", ")}</p>
                    <p className="truncate text-xs text-muted-foreground">{o.shop}{o.area ? `, ${o.area}` : ""} · {when(o.createdAt)}</p>
                  </div>
                  <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`}>{label}</span>
                </div>
                <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {o.files.map((f) => (
                    <li key={f.code} className="truncate">{f.name} · {f.pages} pg × {f.copies} · {f.color ? "Colour" : "B&W"}{f.duplex ? " · Double-sided" : ""}</li>
                  ))}
                </ul>
                <div className="mt-2 text-xs font-semibold">{inr(o.amount)}</div>
                <span role="button" onClick={(e) => { e.preventDefault(); navigate(`/print/track/${encodeURIComponent(o.code)}`); }}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy text-sm font-semibold text-white active:scale-[.98]">
                  {o.delivery ? <Truck className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}Track order
                </span>
                {["printed", "collected"].includes(o.status) && (!o.delivery || o.delivery === "delivered") && !o.reviewed && !o.orderRated && (
                  <span role="button" onClick={(e) => { e.preventDefault(); navigate(`/print/track/${encodeURIComponent(o.files[0].code)}#review`); }}
                    className="mt-2 flex h-10 items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 text-xs font-bold text-amber-800">
                    ★ {o.shopReviewed ? "Rate your order" : `Rate ${o.shop}`}
                  </span>
                )}
                {o.status === "printed" && !o.delivery && (
                  <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[11.5px] text-emerald-900">Show code{o.files.length > 1 ? "s" : ""} <b>{o.files.map((f) => f.code).join(", ")}</b> at the counter to collect.</p>
                )}
              </Link>
            );
}

export default function MyPrints() {
  const [orders, setOrders] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setFailed(false);
    try {
      const ref = await getPrintRef();
      setOrders(ref ? await listMyPrints(ref) : []);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 20000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header title="My prints" />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        {failed ? <ErrorState title="Couldn't load your prints" description="Check your internet and try again." onRetry={load} />
          : orders === null ? <SkeletonList count={3} as={ListRowSkeleton} />
          : orders.length === 0 ? (
            <EmptyState icon={Printer} title="No prints yet" description="Print at a shop near you. Your order codes and status will show here." />
          ) : orders.map((o) => {
            return <PrintCard key={o.code} o={o} />;
          })}
        <Link to="/print" className="block text-center text-xs font-semibold text-gold">Print something new</Link>
      </main>
      <BottomNav />
    </div>
  );
}
