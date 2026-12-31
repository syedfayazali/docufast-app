import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import AdminLayout, { MORE, useViewAsCustomer } from "@/components/AdminLayout";
import { useStaffAccess } from "@/lib/staffAccess";
import StatusBadge from "@/components/StatusBadge";
import {
  FileText, AlertCircle, Calendar, CreditCard, Sparkles, Eye, Truck, CheckCircle2, Inbox, Package,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { SkeletonList } from "@/components/loaders";
import { isNewOrder } from "@/lib/orders";
import { Card, Stat, StatGrid, ListRow, Badge } from "@/components/admin/ui";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—");
const istDay = (d) => new Date(new Date(d).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const hello = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export default function AdminDashboard() {
  const { user } = useAuth();
  const viewAsCustomer = useViewAsCustomer();
  const { can } = useStaffAccess();
  const [apps, setApps] = useState(null);
  const [payments, setPayments] = useState([]);
  const [appts, setAppts] = useState([]);
  const [ships, setShips] = useState([]);
  const [waPrints, setWaPrints] = useState(null);
  const [enquiries, setEnquiries] = useState(0);

  useEffect(() => {
    const load = () => Promise.all([
      backend.entities.Application.list("-created_date", 200).then((r) => setApps(r.filter((a) => a.status !== "Draft"))).catch(() => setApps([])),
      backend.entities.Payment.list("-created_date", 200).then(setPayments).catch(() => {}),
      backend.entities.Appointment.filter({ status: "Booked" }, "slot_start", 300).then(setAppts).catch(() => {}),
      backend.entities.Shipment.list("-created_date", 100).then(setShips).catch(() => {}),
      backend.entities.Enquiry.filter({ status: "new" }, "-created_at", 100).then((r) => setEnquiries(r.length)).catch(() => {}),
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
  const newOrders = list.filter(isNewOrder).length;
  const actionReq = list.filter((a) => a.status === "Action Required").length;
  const inProgress = list.filter((a) => ["Submitted", "Under Review", "Approved"].includes(a.status)).length;
  const toVerify = payments.filter((p) => p.status === "Pending" && (p.utr || p.payment_proof_uri));
  const verifySum = toVerify.reduce((s, p) => s + (Number(p.total) || 0), 0);
  const parcelsToSend = ships.filter((s) => ["Paid", "Received"].includes(s.status)).length;
  const todayRevenue = payments.filter((p) => p.status === "Paid" && istDay(p.paid_at || p.created_date) === today).reduce((s, p) => s + (Number(p.total) || 0), 0);

  const attention = [
    { n: newOrders, label: "New orders to open", to: "/admin-orders?tab=New", icon: Sparkles, tone: "gold" },
    { n: toVerify.length, label: `Payments to verify${verifySum ? ` · ₹${verifySum.toLocaleString("en-IN")}` : ""}`, to: "/admin-payments", icon: CreditCard, tone: "red" },
    { n: actionReq, label: "Waiting on the customer", to: "/admin-orders?tab=Action%20Required", icon: AlertCircle, tone: "orange" },
    { n: enquiries, label: "Website enquiries to call back", to: "/admin-enquiries", icon: Inbox, tone: "amber" },
    { n: todayAppts.length, label: "Appointments today", to: "/admin-appointments", icon: Calendar, tone: "violet" },
    { n: parcelsToSend, label: "Parcels to send", to: "/admin-shipments", icon: Truck, tone: "sky" },
  ];
  const open = attention.filter((a) => a.n > 0);
  const waServices = list.filter((a) => a.source === "whatsapp" || a.source === "instagram");
  const waServiceOpen = waServices.filter((a) => !["Completed", "Rejected", "Cancelled"].includes(a.status)).length;
  const waPrintWaiting = (waPrints || []).filter((o) => ["paid", "printing", "print_failed"].includes(o.status)).length;
  const waToday = waServices.filter((a) => istDay(a.created_date) === today).length + (waPrints || []).filter((o) => istDay(o.createdAt) === today && !["pending_payment", "on_hold", "expired"].includes(o.status)).length;

  const weekAgo = Date.now() - 7 * 864e5;
  const weekRevenue = payments.filter((p) => p.status === "Paid" && new Date(p.paid_at || p.created_date).getTime() > weekAgo).reduce((s, p) => s + (Number(p.total) || 0), 0);
  const firstName = user?.full_name ? user.full_name.split(" ")[0] : "";

  return (
    <AdminLayout
      wide
      title="Today at DocuFast"
      subtitle={`${hello()}${firstName ? `, ${firstName}` : ""} · ${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}`}
      action={<button type="button" onClick={viewAsCustomer} className="hidden items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold text-navy shadow-card lg:inline-flex"><Eye className="h-4 w-4" /> Customer view</button>}
    >
      <StatGrid>
        <Stat label="Collected today" value={`₹${todayRevenue.toLocaleString("en-IN")}`} hint={`₹${weekRevenue.toLocaleString("en-IN")} in the last 7 days`} icon={CreditCard} tone="green" to="/admin-payments" loading={!apps} />
        <Stat label="New orders" value={newOrders} hint="Paid, not opened yet" icon={Sparkles} tone="gold" to="/admin-orders?tab=New" loading={!apps} />
        <Stat label="In progress" value={inProgress} hint={`${actionReq} waiting on the customer`} icon={Package} tone="sky" to="/admin-orders?tab=In%20progress" loading={!apps} />
        <Stat label="Appointments today" value={todayAppts.length} hint={`${appts.length} booked in total`} icon={Calendar} tone="violet" to="/admin-appointments" loading={!apps} />
      </StatGrid>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card title="Needs attention" subtitle="Work waiting for you, most urgent first" flush>
            {!apps ? <div className="p-4"><SkeletonList count={2} /></div> : open.length === 0 ? (
              <ListRow first icon={CheckCircle2} tone="green" title="All caught up" sub="Nothing waiting right now" />
            ) : open.map((a, i) => (
              <ListRow key={a.label} first={i === 0} to={a.to} icon={a.icon} tone={a.tone} title={a.label} right={<Badge tone="navy" className="bg-navy text-white">{a.n}</Badge>} />
            ))}
          </Card>

          <Card title="Latest applications" action={<Link to="/admin-orders?tab=All" className="text-xs font-bold text-navy hover:underline">See all</Link>} flush>
            {!apps ? <div className="p-4"><SkeletonList count={3} /></div> : list.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No applications yet.</p>
            ) : (
              <>
                <table className="hidden w-full text-sm md:table">
                  <thead className="bg-secondary/60 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <tr><th className="px-4 py-2">Service</th><th className="px-4 py-2">Customer</th><th className="px-4 py-2">Date</th><th className="px-4 py-2">Status</th></tr>
                  </thead>
                  <tbody>
                    {list.slice(0, 8).map((a) => (
                      <tr key={a.id} className="border-t border-border hover:bg-secondary/40">
                        <td className="max-w-[260px] px-4 py-2.5"><span className="flex items-center gap-1.5"><Link to={`/admin-orders/${a.id}`} className="truncate font-semibold text-navy hover:underline">{a.service_name}</Link>{isNewOrder(a) && <Badge tone="gold">NEW</Badge>}</span></td>
                        <td className="px-4 py-2.5"><span className="block truncate">{a.customer_name}</span><span className="font-mono text-[11px] text-muted-foreground">{a.reference}</span></td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(a.created_date)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={a.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="md:hidden">
                  {list.slice(0, 5).map((a, i) => (
                    <ListRow key={a.id} first={i === 0} to={`/admin-orders/${a.id}`} icon={FileText} title={<>{a.service_name}{isNewOrder(a) && <Badge tone="gold" className="ml-1.5">NEW</Badge>}</>} sub={`${a.customer_name} · ${a.reference} · ${fmtDate(a.created_date)}`} right={<StatusBadge status={a.status} />} />
                  ))}
                </div>
              </>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="WhatsApp & Instagram" subtitle="Orders from the bots" action={<Link to="/admin-whatsapp" className="text-xs font-bold text-navy hover:underline">Open</Link>}>
            <div className="grid grid-cols-3 gap-2">
              {[["Paid today", waToday], ["Services open", waServiceOpen], ["Prints to do", waPrints ? waPrintWaiting : "…"]].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-emerald-50 px-2 py-2.5 text-center">
                  <p className="font-heading text-lg font-extrabold tabular-nums text-emerald-900">{apps ? v : "…"}</p>
                  <p className="text-[11px] leading-tight text-emerald-800">{k}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Quick links" flush>
            {MORE.filter((m) => can(m.section || "today", "see")).map((m, i) => (
              <ListRow key={m.label} first={i === 0} to={m.to} href={m.href} icon={m.icon} tone={toneOf(m.tile)} title={m.label} sub={m.note} />
            ))}
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}

// The nav keeps Tailwind classes for tiles; map them to the shared tones.
const toneOf = (tile = "") => (tile.includes("emerald") ? "green" : tile.includes("rose") ? "rose" : tile.includes("sky") ? "sky" : tile.includes("violet") ? "violet" : tile.includes("amber") ? "amber" : tile.includes("FFF4DC") ? "gold" : "navy");
