import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, FileText, Printer, Package, CreditCard, CalendarClock, Megaphone, ChevronRight } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { fmtFull } from "@/lib/appointments";
import { getPrintRef, listMyPrints, listMyOffers } from "@/lib/printShops";
import { serviceLabel, statusText as shipText } from "@/lib/delivery";
import { lastSeen, markSeen } from "@/lib/notifSeen";
import PushToggle from "@/components/PushToggle";
import { SkeletonList, NotificationSkeleton } from "@/components/loaders";

// Every kind of update the customer gets, in one list: applications, prints, parcels, payments,
// appointments and DocuFast offers. Each line opens the page it is about.
const KINDS = {
  application: { label: "Applications", icon: FileText, tile: "bg-navy text-white" },
  print: { label: "Prints", icon: Printer, tile: "bg-sky-100 text-sky-800" },
  parcel: { label: "Parcels", icon: Package, tile: "bg-[#FFF4DC] text-[#9A5B00]" },
  payment: { label: "Payments", icon: CreditCard, tile: "bg-emerald-50 text-emerald-700" },
  appointment: { label: "Appointments", icon: CalendarClock, tile: "bg-violet-50 text-violet-700" },
  offer: { label: "Offers", icon: Megaphone, tile: "bg-rose-50 text-rose-700" },
};
const FILTERS = ["all", ...Object.keys(KINDS)];

const appText = (a) => {
  const n = `${a.reference} (${a.service_name})`;
  switch (a.status) {
    case "Submitted": return `Your application ${n} has been submitted and is awaiting review.`;
    case "Under Review": return `Your application ${n} is now under review.`;
    case "Action Required": return `Action required: please respond to our team for ${n}.`;
    case "Approved": return `Good news! Your application ${n} has been approved.`;
    case "Completed": return `Your application ${n} is completed. Documents delivered.`;
    case "Rejected": return `Your application ${n} has been rejected.`;
    case "Cancelled": return `Your application ${n} was cancelled.`;
    default: return `Your application ${n} was created.`;
  }
};
const PRINT_TEXT = {
  unpaid: "is waiting for payment",
  printing: "is paid and in the print queue",
  counter: "is waiting at the shop counter",
  printed: "is printed and ready to collect",
  collected: "was collected. Thank you!",
  refunded: "was refunded",
  expired: "expired before it was printed",
};
const DELIVERY_TEXT = { assigned: "A rider is assigned", picked_up: "Picked up by the rider", out_for_delivery: "Out for delivery", delivered: "Delivered" };
const PAY_TEXT = {
  Pending: (p) => `Payment of ₹${p.total || 0} is due for ${p.application_ref} (${p.service_name || "application"}).`,
  Paid: (p) => `Payment of ₹${p.total || 0} received for ${p.application_ref}. Receipt ready.`,
  Failed: (p) => `Payment for ${p.application_ref} failed. Please try again.`,
  Refunded: (p) => `₹${p.total || 0} for ${p.application_ref} was refunded.`,
};

const fmtAgo = (d) => {
  if (!d) return "";
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

async function loadAll(user) {
  const safe = (p) => p.catch(() => []);
  const ref = await getPrintRef().catch(() => null);
  const [apps, appts, ups, ships, pays, prints, offers] = await Promise.all([
    safe(backend.entities.Application.filter({ created_by_id: user.id }, "-updated_date")),
    safe(backend.entities.Appointment.filter({ created_by_id: user.id }, "-updated_date", 20)),
    safe(backend.entities.ApplicationUpdate.list("-created_date", 60)),
    safe(backend.entities.Shipment.filter({ created_by_id: user.id }, "-created_date", 10)),
    safe(backend.entities.Payment.filter({ created_by_id: user.id }, "-created_date", 30)),
    ref ? safe(listMyPrints(ref)) : [],
    ref ? safe(listMyOffers(ref)) : [],
  ]);
  const events = (await Promise.all(ships.map((s) =>
    safe(backend.entities.ShipmentEvent.filter({ shipment_id: s.id }, "-created_date", 20)).then((evs) => evs.map((e) => ({ e, s })))
  ))).flat();

  const byId = Object.fromEntries(apps.map((a) => [a.id, a]));
  const out = [];
  apps.forEach((a) => out.push({ id: "a" + a.id, kind: "application", text: appText(a), at: a.updated_date || a.created_date, to: `/applications/${a.id}`, flag: a.status === "Action Required" }));
  ups.filter((u) => byId[u.application_id]).forEach((u) => out.push({
    id: "u" + u.id, kind: "application",
    text: `${byId[u.application_id].reference}: ${u.title || "New update"}${u.ref_number ? ` – ${u.ref_label || "Ref"} ${u.ref_number}` : ""}`,
    at: u.created_date, to: `/applications/${u.application_id}`, flag: !u.seen_at,
  }));
  appts.forEach((a) => {
    out.push({
      id: "p" + a.id, kind: "appointment", to: "/my-appointments", at: a.updated_date || a.created_date,
      flag: a.status === "Cancelled" && a.cancelled_by === "admin",
      text: a.status === "Booked" ? `Appointment ${a.reference} confirmed for ${fmtFull(a.slot_start)}.`
        : a.status === "Cancelled" ? `Appointment ${a.reference} (${fmtFull(a.slot_start)}) was cancelled${a.cancelled_by === "admin" ? " by our office" : ""}.`
        : `Appointment ${a.reference} marked ${a.status}.`,
    });
    const until = new Date(a.slot_start).getTime() - Date.now();
    if (a.status === "Booked" && until > 0 && until < 24 * 3600000) {
      out.push({ id: "r" + a.id, kind: "appointment", to: "/my-appointments", at: new Date(Date.now() - 1000).toISOString(), flag: true, pin: true,
        text: `Reminder: your appointment ${a.reference} is at ${fmtFull(a.slot_start)}. Please bring your original documents.` });
    }
  });
  events.forEach(({ e, s }) => out.push({
    id: "e" + e.id, kind: "parcel", to: `/shipments/${s.id}`, at: e.created_date, flag: e.status === "Top-up due" || e.status === "Not delivered",
    text: `${serviceLabel(s.service)} ${s.reference}: ${shipText(e.status)}${e.place ? ` · ${e.place}` : ""}${e.message ? ` – ${e.message}` : ""}`,
  }));
  pays.forEach((p) => out.push({
    id: "m" + p.id, kind: "payment", at: p.paid_at || p.created_date, flag: p.status === "Pending" || p.status === "Failed",
    to: p.status === "Paid" ? `/receipt/${p.id}` : p.application_id ? `/applications/${p.application_id}` : "/payments",
    text: (PAY_TEXT[p.status] || PAY_TEXT.Pending)(p),
  }));
  prints.forEach((o) => {
    const files = o.files?.length > 1 ? `${o.files.length} files` : o.files?.[0]?.name || "Your print";
    const shop = o.shop ? ` at ${o.shop}` : "";
    const last = o.files?.reduce((m, f) => [f.collectedAt, f.printedAt].filter(Boolean).reduce((x, y) => (y > x ? y : x), m), o.createdAt) || o.createdAt;
    out.push({ id: "o" + o.code, kind: "print", to: "/orders?type=print", at: last, flag: o.status === "printed" || o.status === "unpaid",
      text: o.delivery && DELIVERY_TEXT[o.delivery] ? `${files}${shop}: ${DELIVERY_TEXT[o.delivery]}.` : `${files}${shop} ${PRINT_TEXT[o.status] || "was ordered"}.` });
  });
  offers.forEach((o) => out.push({ id: "f" + o.id, kind: "offer", at: o.at, to: o.url || null, title: o.title, text: o.body, image: o.image }));

  return out.sort((x, y) => (y.pin ? 1 : 0) - (x.pin ? 1 : 0) || new Date(y.at) - new Date(x.at));
}

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [seenBefore] = useState(() => (user ? lastSeen(user.id) : 0));

  const refresh = useCallback(() => {
    if (!user) return;
    loadAll(user).then(setItems).catch(() => {}).finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    refresh();
    markSeen(user.id);
    const subs = ["Application", "ApplicationUpdate", "Appointment", "Shipment", "ShipmentEvent", "Payment"]
      .map((n) => backend.entities[n]?.subscribe?.(() => refresh()));
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 60000);
    return () => { subs.forEach((off) => off && off()); clearInterval(t); };
  }, [user, refresh]);

  const counts = useMemo(() => items.reduce((c, n) => ({ ...c, [n.kind]: (c[n.kind] || 0) + 1 }), {}), [items]);
  const shown = filter === "all" ? items : items.filter((n) => n.kind === filter);

  const open = (n) => {
    if (!n.to) return;
    if (/^https?:/.test(n.to)) window.open(n.to, "_blank", "noopener");
    else navigate(n.to);
  };

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header title="Notifications" />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        <PushToggle className="mb-3" />

        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filter notifications">
          {FILTERS.filter((f) => f === "all" || counts[f]).map((f) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold ${filter === f ? "bg-navy text-white" : "border border-border bg-white text-navy"}`}
            >
              {f === "all" ? "All" : KINDS[f].label}{f !== "all" && ` · ${counts[f]}`}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {loading ? (
            <SkeletonList count={4} as={NotificationSkeleton} />
          ) : shown.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications" description="Updates about your applications, prints, parcels, payments, appointments and offers will appear here." />
          ) : (
            shown.map((n) => {
              const K = KINDS[n.kind];
              const isNew = n.pin || new Date(n.at).getTime() > seenBefore;
              const Tag = n.to ? "button" : "div";
              return (
                <Tag
                  key={n.id}
                  type={n.to ? "button" : undefined}
                  onClick={n.to ? () => open(n) : undefined}
                  className={`flex w-full items-start gap-3 rounded-2xl border bg-white p-4 text-left shadow-card ${n.flag || isNew ? "border-gold/50" : "border-border"}`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${K.tile}`}><K.icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{n.kind === "offer" ? "Offer" : K.label.replace(/s$/, "")}</span>
                      {isNew && <span className="rounded-full bg-gold px-1.5 py-px text-[10px] font-bold text-navy">NEW</span>}
                    </span>
                    {n.title && <span className="mt-0.5 block text-sm font-bold text-navy">{n.title}</span>}
                    <span className="mt-0.5 block text-sm text-foreground">{n.text}</span>
                    {n.image && <img src={n.image} alt="" loading="lazy" className="mt-2 max-h-40 w-full rounded-xl object-cover" />}
                    <span className="mt-1 block text-[11px] text-muted-foreground">{n.pin ? "Coming up" : fmtAgo(n.at)}</span>
                  </span>
                  {n.to && <ChevronRight className="mt-3 h-4 w-4 shrink-0 text-muted-foreground" />}
                </Tag>
              );
            })
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
