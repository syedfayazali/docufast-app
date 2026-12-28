import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileText, Printer, Search, Truck, ShoppingBag } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import StatusBadge, { statusLabel } from "@/components/StatusBadge";
import EmptyState from "@/components/EmptyState";
import { useToast } from "@/components/ui/use-toast";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { SkeletonList } from "@/components/loaders";
import { getPrintRef, listMyPrints } from "@/lib/printShops";
import { PrintCard } from "@/pages/MyPrints";
import { ShipmentCard } from "@/pages/Shipments";

// One place for everything the customer ordered: document applications, prints and shipments.
const TYPES = {
  application: { label: "Application", plural: "Applications", icon: FileText, cls: "bg-indigo-50 text-navy" },
  print: { label: "Print", plural: "Prints", icon: Printer, cls: "bg-sky-100 text-sky-800" },
  shipment: { label: "Shipment", plural: "Shipments", icon: Truck, cls: "bg-amber-100 text-amber-800" },
};
const TABS = ["all", "application", "print", "shipment"];
const APP_FILTERS = ["All", "Draft", "Submitted", "Under Review", "Action Required", "Completed", "Rejected"];

export function TypeBadge({ type }) {
  const t = TYPES[type];
  const Icon = t.icon;
  return <span className={`mb-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${t.cls}`}><Icon className="h-3 w-3" />{t.label}</span>;
}

const nextStep = (status) => ({
  Draft: "Complete payment to submit", Submitted: "Awaiting review", "Under Review": "In progress with our team",
  "Action Required": "Action needed from you", Approved: "Awaiting delivery", Completed: "Documents delivered", Rejected: "Application rejected",
}[status] || "In progress");
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

function ApplicationCard({ a }) {
  const needs = a.status === "Draft" || a.status === "Action Required";
  return (
    <div className="rounded-2xl border border-border bg-white px-3.5 py-3 shadow-card">
      <Link to={`/applications/${a.id}`} className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-navy"><FileText className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-heading text-[14.5px] font-extrabold text-navy">{a.service_name}</span>
          <span className="block truncate text-[11.5px] text-muted-foreground">{a.reference || a.id} · {fmtDate(a.created_date)} · ₹{a.total || 0}</span>
        </span>
        <StatusBadge status={a.status} />
      </Link>
      {needs && <p className="mt-2 pl-[52px] text-[11.5px] font-semibold text-[#9A5B00]">Next: {nextStep(a.status)}</p>}
      {a.status === "Draft" && (
        <Link to={`/pay?app=${a.id}`} className="mt-2 block rounded-xl bg-gold py-2.5 text-center text-xs font-bold text-navy">Complete payment · ₹{a.total || 0}</Link>
      )}
    </div>
  );
}

export default function Orders() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const type = TABS.includes(params.get("type")) ? params.get("type") : "all";
  const [appFilter, setAppFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [apps, setApps] = useState(null);
  const [prints, setPrintsRaw] = useState(() => { try { return user ? JSON.parse(sessionStorage.getItem("df_my_prints_" + user.id)) : null; } catch { return null; } });
  const setPrints = (v) => setPrintsRaw((prev) => {
    const next = typeof v === "function" ? v(prev) : v;
    try { if (user) sessionStorage.setItem("df_my_prints_" + user.id, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const [ships, setShips] = useState(null);
  const prevStatus = useRef({});

  useEffect(() => {
    if (!user) return undefined;
    const loadApps = () => backend.entities.Application.filter({ created_by_id: user.id }, "-created_date").then((rows) => {
      setApps(rows); rows.forEach((r) => { prevStatus.current[r.id] = r.status; });
    }).catch(() => setApps([]));
    const loadShips = () => backend.entities.Shipment.filter({ created_by_id: user.id }, "-created_date", 100).then(setShips).catch(() => setShips([]));
    const loadPrints = () => getPrintRef().then((ref) => (ref ? listMyPrints(ref) : [])).then(setPrints).catch(() => setPrints((p) => p || []));
    loadApps(); loadShips(); loadPrints();

    const offApps = backend.entities.Application.subscribe((event) => {
      const rec = event.data;
      if (event.type === "delete") { setApps((prev) => (prev || []).filter((a) => a.id !== event.id)); return; }
      if (!rec || rec.created_by_id !== user.id) return;
      setApps((prev) => { const list = prev || []; return list.some((a) => a.id === rec.id) ? list.map((a) => (a.id === rec.id ? rec : a)) : [rec, ...list]; });
      const old = prevStatus.current[rec.id];
      if (old && old !== rec.status) toast({ title: "Application status updated", description: `${rec.reference || rec.service_name}: ${old} → ${rec.status}` });
      prevStatus.current[rec.id] = rec.status;
    });
    const offShips = backend.entities.Shipment.subscribe(() => loadShips());
    const t = setInterval(() => document.visibilityState === "visible" && loadPrints(), 30000);
    return () => { offApps && offApps(); offShips && offShips(); clearInterval(t); };
  }, [user, toast]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const has = (...v) => !q || v.some((x) => String(x || "").toLowerCase().includes(q));
    const all = [
      ...(apps || []).filter((a) => appFilter === "All" || a.status === appFilter || type === "all")
        .filter((a) => has(a.service_name, a.reference)).map((a) => ({ type: "application", at: a.created_date, key: "a" + a.id, a })),
      ...(prints || []).filter((o) => has(o.shop, ...o.files.map((f) => f.code), ...o.files.map((f) => f.name))).map((o) => ({ type: "print", at: o.createdAt, key: "p" + o.code, o })),
      ...(ships || []).filter((s) => has(s.reference, s.tracking_number, s.receiver_name, s.receiver_pin)).map((s) => ({ type: "shipment", at: s.created_date, key: "s" + s.id, s })),
    ];
    return all.filter((i) => type === "all" || i.type === type).sort((x, y) => new Date(y.at) - new Date(x.at));
  }, [apps, prints, ships, type, appFilter, query]);

  const count = { application: apps?.length || 0, print: prints?.length || 0, shipment: ships?.length || 0 };
  count.all = count.application + count.print + count.shipment;
  // Show each kind as soon as it arrives instead of waiting for the slowest one.
  const pending = { application: apps === null, print: prints === null, shipment: ships === null };
  pending.all = pending.application && pending.print && pending.shipment;
  const loading = pending[type];
  const more = type === "all" && !loading && (pending.application || pending.print || pending.shipment);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back={false} title="My orders" />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="tablist">
          {TABS.map((k) => {
            const on = type === k;
            const label = { all: "All", application: "Services", print: "Prints", shipment: "Parcels" }[k];
            return (
              <button key={k} role="tab" aria-selected={on} onClick={() => setParams(k === "all" ? {} : { type: k }, { replace: true })}
                className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-bold transition-colors ${on ? "bg-navy text-white" : "border border-border bg-white text-navy"}`}>
                {label}{!pending[k] && count[k] > 0 && <span className={`ml-1.5 text-[11px] ${on ? "text-white/70" : "text-muted-foreground"}`}>{count[k]}</span>}
              </button>
            );
          })}
        </div>

        {count.all > 5 && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 shadow-card">
            <Search className="h-5 w-5 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by ID, code, service or name"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          </div>
        )}

        {type === "application" && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {APP_FILTERS.map((f) => (
              <button key={f} onClick={() => setAppFilter(f)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${appFilter === f ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"}`}>{statusLabel(f)}</button>
            ))}
          </div>
        )}

        <div className="mt-3 space-y-2.5">
          {loading ? <SkeletonList count={3} />
            : items.length === 0 && !more ? (
              <EmptyState icon={type === "all" ? ShoppingBag : TYPES[type].icon}
                title={type === "all" ? "No orders yet" : `No ${TYPES[type].plural.toLowerCase()}`}
                description={type === "print" ? "Print at a shop near you. Your codes and status will show here." : type === "shipment" ? "Send a parcel with DocuFast Delivery." : "Your applications, prints and shipments will show here."}
                action={<Link to={type === "print" ? "/print" : type === "shipment" ? "/send" : "/services"} className="rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">{type === "print" ? "Print near you" : type === "shipment" ? "Send a parcel" : "Browse services"}</Link>} />
            ) : items.map((i) => (
              i.type === "application" ? <ApplicationCard key={i.key} a={i.a} />
                : i.type === "print" ? <PrintCard key={i.key} o={i.o} compact />
                  : <ShipmentCard key={i.key} s={i.s} compact />
            ))}
          {more && <SkeletonList count={1} />}
        </div>

      </main>
      <BottomNav />
    </div>
  );
}
