import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Truck } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { Tabs, SearchBox, Toolbar, StatGrid, Stat as KStat } from "@/components/admin/ui";
import EmptyState from "@/components/EmptyState";
import { InlineLoader } from "@/components/loaders";
import { backend } from "@/api/backend";
import { STATUS_STYLE, statusText, serviceLabel, inr, kg, when } from "@/lib/delivery";

const TABS = [
  ["Needs action", (s) => ["Paid", "Received"].includes(s.status)],
  ["Waiting", (s) => ["Top-up due", "Pending payment"].includes(s.status)],
  ["In transit", (s) => ["Booked", "In transit", "Out for delivery"].includes(s.status)],
  ["Delivered", (s) => s.status === "Delivered"],
  ["Problems", (s) => ["Not delivered", "Returned", "Cancelled"].includes(s.status)],
  ["All", () => true],
];

export default function AdminShipments() {
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("Needs action");
  const [q, setQ] = useState("");

  useEffect(() => {
    const load = () => backend.entities.Shipment.list("-created_date", 300).then(setRows).catch(() => setRows([]));
    load();
    const off = backend.entities.Shipment.subscribe(() => load());
    return () => off && off();
  }, []);

  const counts = useMemo(() => Object.fromEntries(TABS.map(([n, f]) => [n, (rows || []).filter(f).length])), [rows]);
  const list = useMemo(() => {
    const f = TABS.find(([n]) => n === tab)[1];
    const t = q.trim().toLowerCase();
    return (rows || []).filter(f).filter((s) =>
      !t || [s.reference, s.tracking_number, s.sender_name, s.sender_phone, s.receiver_name, s.receiver_pin].some((v) => String(v || "").toLowerCase().includes(t)));
  }, [rows, tab, q]);

  return (
    <AdminLayout title="Delivery" subtitle="Parcels to weigh, book and track">
      <StatGrid className="grid-cols-3 md:grid-cols-3">
        <KStat label="To weigh / book" value={rows ? counts["Needs action"] : "–"} tone="amber" />
        <KStat label="In transit" value={rows ? counts["In transit"] : "–"} tone="sky" />
        <KStat label="Problems" value={rows ? counts.Problems : "–"} tone="red" />
      </StatGrid>
      <Toolbar className="mt-4">
        <Tabs value={tab} onChange={setTab} items={TABS.map(([n]) => [n, n, rows ? counts[n] || 0 : null])} />
        <SearchBox value={q} onChange={setQ} placeholder="Booking, article no., name, phone, PIN" />
      </Toolbar>

      <div className="mt-3 space-y-2">
        {rows === null ? <InlineLoader message="Loading shipments…" /> : list.length === 0 ? (
          <EmptyState icon={Truck} title="Nothing here" description="Shipments show up here as soon as a customer pays." />
        ) : list.map((s) => (
          <Link key={s.id} to={`/admin-shipments/${s.id}`} className="block rounded-xl border border-border bg-white p-3 shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{s.reference} · {s.sender_name}</p>
                <p className="truncate text-xs text-muted-foreground">To {s.receiver_name}, {s.receiver_pin} · {serviceLabel(s.service)} · {kg(s.real_weight_g || s.declared_weight_g)}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${STATUS_STYLE[s.status] || ""}`}>{statusText(s.status)}</span>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">{inr(s.total_inr)} · {s.tracking_number || "no article no. yet"} · {when(s.created_date)}</p>
          </Link>
        ))}
      </div>
    </AdminLayout>
  );
}
