import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Box, Plus, Search, Truck } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { SkeletonList, ListRowSkeleton } from "@/components/loaders";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { STATUS_STYLE, statusText, serviceLabel, progress, when, INDIA_POST_SITE } from "@/lib/delivery";

const TABS = [
  ["Active", (s) => !["Delivered", "Returned", "Cancelled", "Pending payment"].includes(s.status)],
  ["Delivered", (s) => s.status === "Delivered"],
  ["All", () => true],
];

export function ShipmentCard({ s, badge = null, compact = false }) {
  const pct = progress(s.status);
  if (compact) {
    return (
      <Link to={`/shipments/${s.id}`} className="flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3 shadow-card">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800"><Truck className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-heading text-[14.5px] font-extrabold text-navy">Parcel to {s.receiver_pin}</span>
          <span className="block truncate text-[11.5px] text-muted-foreground">{s.tracking_number || s.reference} · {when(s.created_date || s.updated_date)}{s.total_inr ? ` · ₹${s.total_inr}` : ""}</span>
        </span>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[s.status] || ""}`}>{statusText(s.status)}</span>
      </Link>
    );
  }
  return (
    <Link to={`/shipments/${s.id}`} className="block rounded-2xl border border-border bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">{badge}
          <p className="truncate text-sm font-bold">To {s.receiver_name} · {s.receiver_pin}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{serviceLabel(s.service)} · {s.tracking_number || s.reference}</p>
        </div>
        <span className={`shrink-0 shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[s.status] || ""}`}>{statusText(s.status)}</span>
      </div>
      <div className="mt-3 h-1.5 rounded-full bg-secondary">
        <div className={`h-full rounded-full ${pct === 100 ? "bg-emerald-600" : "bg-gold"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-[11.5px] text-muted-foreground">Updated {when(s.updated_date)}</p>
    </Link>
  );
}

export default function Shipments() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("Active");
  const [track, setTrack] = useState("");
  const [trackMsg, setTrackMsg] = useState("");

  useEffect(() => {
    if (!user) return undefined;
    const load = () => backend.entities.Shipment.filter({ created_by_id: user.id }, "-created_date", 100).then(setRows).catch(() => setRows([]));
    load();
    const off = backend.entities.Shipment.subscribe(() => load());
    return () => off && off();
  }, [user]);

  const findTracking = (e) => {
    e.preventDefault();
    const t = track.replace(/\s/g, "").toUpperCase();
    if (!t) return;
    const hit = (rows || []).find((s) => s.tracking_number === t || s.reference === t);
    if (hit) window.location.assign(`/shipments/${hit.id}`);
    else setTrackMsg(`${t} is not one of your DocuFast bookings. For items sent elsewhere, check it on India Post's website.`);
  };

  const fn = TABS.find(([n]) => n === tab)[1];
  const list = (rows || []).filter(fn);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header title="My shipments" />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        <form onSubmit={findTracking} className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 shadow-card">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input value={track} onChange={(e) => { setTrack(e.target.value); setTrackMsg(""); }} placeholder="Track a shipment no." className="w-full bg-transparent text-sm outline-none" aria-label="Tracking number" />
          <button className="rounded-lg bg-navy px-3 py-1.5 text-xs font-semibold text-white">Track</button>
        </form>
        {trackMsg && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {trackMsg} <a href={INDIA_POST_SITE} target="_blank" rel="noreferrer" className="font-semibold underline">Open India Post</a>
          </p>
        )}

        <div className="flex gap-2">
          {TABS.map(([n]) => (
            <button key={n} onClick={() => setTab(n)} className={`rounded-full px-4 py-2 text-xs font-semibold ${tab === n ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"}`}>{n}</button>
          ))}
        </div>

        {rows === null ? (
          <SkeletonList count={3} as={ListRowSkeleton} />
        ) : list.length === 0 ? (
          <EmptyState icon={Truck} title={tab === "Delivered" ? "Nothing delivered yet" : "No shipments here"} description="Send a document or parcel anywhere in India with DocuFast Delivery." />
        ) : (
          list.map((s) => <ShipmentCard key={s.id} s={s} />)
        )}

        <Link to="/send" className="flex h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-gold bg-amber-50/50 text-sm font-bold text-amber-800">
          <Plus className="h-4 w-4" /> Send a parcel
        </Link>
        <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Box className="h-3.5 w-3.5" /> DocuFast Delivery is sent via India Post.</p>
      </main>
      <BottomNav />
    </div>
  );
}
