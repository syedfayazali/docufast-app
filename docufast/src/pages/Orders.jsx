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
import PushToggle from "@/components/PushToggle";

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
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <Link to={`/applications/${a.id}`} className="block">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <TypeBadge type="application" />
            <p className="font-mono text-xs font-semibold text-navy">{a.reference || a.id}</p>
          </div>
          <StatusBadge status={a.status} />
        </div>
        <h3 className="mt-2 font-heading text-sm font-semibold text-foreground">{a.service_name}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{a.status === "Draft" ? "Started" : "Submitted"} {fmtDate(a.created_date)} · ₹{a.total || 0}</p>
        <p className="mt-2 text-[11px] font-medium text-gold">Next: {nextStep(a.status)}</p>
      </Link>
      {a.status === "Draft" && (
        <Link to={`/pay?app=${a.id}`} className="mt-3 block rounded-xl bg-gold py-2.5 text-center text-xs font-bold text-navy">Complete payment · ₹{a.total || 0}</Link>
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
      <Header title="My Orders" />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        <PushToggle nudge className="mb-3" />
        <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border bg-white p-1 shadow-card">
          {TABS.map((k) => {
            const Icon = k === "all" ? ShoppingBag : TYPES[k].icon;
            const on = type === k;
            return (
              <button key={k} onClick={() => setParams(k === "all" ? {} : { type: k }, { replace: true })}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition-colors ${on ? "bg-navy text-white" : "text-muted-foreground"}`}>
                <Icon className="h-4 w-4" />
                <span>{k === "all" ? "All" : TYPES[k].plural}</span>
                <span className={`text-[10px] ${on ? "text-white/70" : "text-muted-foreground/80"}`}>{pending[k] ? "·" : count[k]}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 shadow-card">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by ID, code, service or name"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </div>

        {type === "application" && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {APP_FILTERS.map((f) => (
              <button key={f} onClick={() => setAppFilter(f)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${appFilter === f ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"}`}>{statusLabel(f)}</button>
            ))}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {loading ? <SkeletonList count={3} />
            : items.length === 0 && !more ? (
              <EmptyState icon={type === "all" ? ShoppingBag : TYPES[type].icon}
                title={type === "all" ? "No orders yet" : `No ${TYPES[type].plural.toLowerCase()}`}
                description={type === "print" ? "Print at a shop near you. Your codes and status will show here." : type === "shipment" ? "Send a parcel with DocuFast Delivery." : "Your applications, prints and shipments will show here."}
                action={<Link to={type === "print" ? "/print" : type === "shipment" ? "/send" : "/services"} className="rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">{type === "print" ? "Print near you" : type === "shipment" ? "Send a parcel" : "Browse services"}</Link>} />
            ) : items.map((i) => (
              i.type === "application" ? <ApplicationCard key={i.key} a={i.a} />
                : i.type === "print" ? <PrintCard key={i.key} o={i.o} badge={<TypeBadge type="print" />} />
                  : <ShipmentCard key={i.key} s={i.s} badge={<TypeBadge type="shipment" />} />
            ))}
          {more && <SkeletonList count={1} />}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
          <Link to="/services" className="rounded-xl border border-border bg-white py-2.5 text-navy">Apply for a service</Link>
          <Link to="/print" className="rounded-xl border border-border bg-white py-2.5 text-navy">Print near you</Link>
          <Link to="/send" className="rounded-xl border border-border bg-white py-2.5 text-navy">Send a parcel</Link>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
