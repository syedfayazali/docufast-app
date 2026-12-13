import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import AdminLayout, { MORE, useViewAsCustomer } from "@/components/AdminLayout";
import StatusBadge from "@/components/StatusBadge";
import {
  FileText, AlertCircle, Calendar, CreditCard, Sparkles, ChevronRight, Eye, Truck, CheckCircle2, MessageCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { SkeletonList } from "@/components/loaders";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—");
const istDay = (d) => new Date(new Date(d).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const hello = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export default function AdminDashboard() {
  const { user } = useAuth();
  const viewAsCustomer = useViewAsCustomer();
  const [apps, setApps] = useState(null);
  const [payments, setPayments] = useState([]);
  const [appts, setAppts] = useState([]);
  const [ships, setShips] = useState([]);
  const [waPrints, setWaPrints] = useState(null);

  useEffect(() => {
    const load = () => Promise.all([
      backend.entities.Application.list("-created_date", 200).then((r) => setApps(r.filter((a) => a.status !== "Draft"))).catch(() => setApps([])),
      backend.entities.Payment.list("-created_date", 200).then(setPayments).catch(() => {}),
      backend.entities.Appointment.filter({ status: "Booked" }, "slot_start", 300).then(setAppts).catch(() => {}),
      backend.entities.Shipment.list("-created_date", 100).then(setShips).catch(() => {}),
    ]);
    load();
    // Print orders placed on WhatsApp live in the print system; admins only (best effort).
    const loadPrints = async () => {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/whatsapp?admin=prints", { headers: { Authorization: `Bearer ${data?.session?.access_token || ""}` } });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setWaPrints(j.orders || []);
    };
    loadPrints().catch(() => {});
    const t = setInterval(() => loadPrints().catch(() => {}), 60000);
    const subs = ["Application", "Payment", "Appointment", "Shipment"].map((n) => backend.entities[n]?.subscribe?.(() => load()));
    return () => { clearInterval(t); subs.forEach((off) => off && off()); };
  }, []);

  const list = apps || [];
  const today = istDay(Date.now());
  const todayAppts = appts.filter((a) => istDay(a.slot_start) === today);
  const newOrders = list.filter((a) => !a.admin_seen_at).length;
  const actionReq = list.filter((a) => a.status === "Action Required").length;
  const inProgress = list.filter((a) => ["Submitted", "Under Review", "Approved"].includes(a.status)).length;
  const toVerify = payments.filter((p) => p.status === "Pending" && (p.utr || p.payment_proof_uri));
  const verifySum = toVerify.reduce((s, p) => s + (Number(p.total) || 0), 0);
  const parcelsToSend = ships.filter((s) => ["Paid", "Received"].includes(s.status)).length;
  const todayRevenue = payments.filter((p) => p.status === "Paid" && istDay(p.paid_at || p.created_date) === today).reduce((s, p) => s + (Number(p.total) || 0), 0);

  const attention = [
    { n: newOrders, label: "New orders to open", to: "/admin-orders?tab=New", icon: Sparkles, tile: "bg-[#FFF4DC] text-[#9A5B00]" },
    { n: toVerify.length, label: `Payments to verify${verifySum ? ` · ₹${verifySum.toLocaleString("en-IN")}` : ""}`, to: "/admin-payments", icon: CreditCard, tile: "bg-red-50 text-red-700" },
    { n: actionReq, label: "Waiting on the customer", to: "/admin-orders?tab=Action%20Required", icon: AlertCircle, tile: "bg-orange-50 text-orange-700" },
    { n: todayAppts.length, label: "Appointments today", to: "/admin-appointments", icon: Calendar, tile: "bg-violet-50 text-violet-700" },
    { n: parcelsToSend, label: "Parcels to send", to: "/admin-shipments", icon: Truck, tile: "bg-sky-50 text-sky-700" },
  ];
  const open = attention.filter((a) => a.n > 0);
  const waServices = list.filter((a) => a.source === "whatsapp" || a.source === "instagram");
  const waServiceOpen = waServices.filter((a) => !["Completed", "Rejected", "Cancelled"].includes(a.status)).length;
  const waPrintWaiting = (waPrints || []).filter((o) => ["paid", "printing", "print_failed"].includes(o.status)).length;
  const waToday = waServices.filter((a) => istDay(a.created_date) === today).length + (waPrints || []).filter((o) => istDay(o.createdAt) === today && !["pending_payment", "on_hold", "expired"].includes(o.status)).length;

  return (
    <AdminLayout>
      {/* Today */}
      <section className="relative overflow-hidden rounded-3xl bg-navy p-5 text-white shadow-card">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold/20" />
        <p className="text-sm text-white/75">{hello()}{user?.full_name ? `, ${user.full_name.split(" ")[0]}` : ""}</p>
        <h1 className="mt-0.5 font-heading text-2xl font-extrabold">Today at DocuFast</h1>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["Collected", `₹${todayRevenue.toLocaleString("en-IN")}`],
            ["In progress", inProgress],
            ["Appointments", todayAppts.length],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white/10 px-3 py-2.5">
              <p className="font-heading text-lg font-extrabold leading-tight">{apps ? v : "…"}</p>
              <p className="text-[11px] text-white/70">{k}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Needs attention */}
      <section className="mt-5">
        <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Needs attention</h2>
        {!apps ? <SkeletonList count={2} /> : open.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-5 w-5" /></span>
            <p className="text-sm font-semibold text-navy">All caught up. Nothing waiting right now.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
            {open.map((a, i) => (
              <Link key={a.label} to={a.to} className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t border-border" : ""}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${a.tile}`}><a.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1 text-sm font-semibold text-navy">{a.label}</span>
                <span className="rounded-full bg-navy px-2.5 py-0.5 text-xs font-bold text-white">{a.n}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* WhatsApp orders */}
      <section className="mt-5">
        <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">WhatsApp & Instagram orders</h2>
        <Link to="/admin-whatsapp" className="block rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-card">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"><MessageCircle className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-emerald-900">Orders from the WhatsApp and Instagram bots</span>
              <span className="block text-xs text-emerald-800">Service orders and print orders in one place</span>
            </span>
            <ChevronRight className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              ["Paid today", waToday],
              ["Services open", waServiceOpen],
              ["Prints to do", waPrints ? waPrintWaiting : "…"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/80 px-3 py-2">
                <p className="font-heading text-base font-extrabold leading-tight text-emerald-900">{apps ? v : "…"}</p>
                <p className="text-[11px] text-emerald-800">{k}</p>
              </div>
            ))}
          </div>
        </Link>
      </section>

      {/* Quick tools */}
      <section className="mt-5">
        <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Tools</h2>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {MORE.map((m) => {
            const body = (<><span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${m.tile}`}><m.icon className="h-5 w-5" /></span><span className="mt-1.5 text-center text-xs font-semibold leading-tight text-navy">{m.label}</span></>);
            const cls = "flex flex-col items-center rounded-2xl border border-border bg-white px-2 py-3 shadow-card";
            return m.href ? <a key={m.label} href={m.href} target="_blank" rel="noopener" className={cls}>{body}</a> : <Link key={m.label} to={m.to} className={cls}>{body}</Link>;
          })}
          <button type="button" onClick={viewAsCustomer} className="flex flex-col items-center rounded-2xl border border-border bg-white px-2 py-3 shadow-card">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-navy text-white"><Eye className="h-5 w-5" /></span>
            <span className="mt-1.5 text-center text-xs font-semibold leading-tight text-navy">Customer view</span>
          </button>
        </div>
      </section>

      {/* Latest */}
      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Latest applications</h2>
          <Link to="/admin-orders?tab=All" className="text-xs font-bold text-navy">See all</Link>
        </div>
        {!apps ? <SkeletonList count={3} /> : list.length === 0 ? (
          <p className="px-1 text-sm text-muted-foreground">No applications yet.</p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
            {list.slice(0, 5).map((a, i) => (
              <Link key={a.id} to={`/admin-orders/${a.id}`} className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t border-border" : ""}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy/5 text-navy"><FileText className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-navy">{a.service_name}{!a.admin_seen_at && <span className="ml-1.5 rounded-full bg-gold px-1.5 py-px text-[10px] font-bold text-navy">NEW</span>}</span>
                  <span className="block truncate text-xs text-muted-foreground">{a.customer_name} · {a.reference} · {fmtDate(a.created_date)}</span>
                </span>
                <StatusBadge status={a.status} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
