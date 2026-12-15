import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, MessageCircle, ExternalLink, RefreshCw, Printer, FileText } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import StatusBadge from "@/components/StatusBadge";
import { InlineLoader } from "@/components/loaders";
import { supabase } from "@/lib/supabase";
import { backend } from "@/api/backend";
import { when } from "@/lib/orders";
import { PRINT_BASE } from "@/lib/printShops";

// Everything customers ordered through the DocuFast WhatsApp and Instagram bots, in one list:
//  - service orders (applications with source = 'whatsapp' or 'instagram', same as Admin › Orders)
//  - print orders (they live in the print system; the server fetches them for admins: GET /api/whatsapp?admin=prints)
const PRINT_STATUS = {
  pending_payment: ["Not paid", "bg-amber-50 text-amber-700"],
  on_hold: ["Pay at counter", "bg-amber-50 text-amber-700"],
  paid: ["Paid · waiting to print", "bg-sky-50 text-sky-700"],
  printing: ["Printing", "bg-sky-50 text-sky-700"],
  printed: ["Printed · ready", "bg-emerald-50 text-emerald-700"],
  collected: ["Collected", "bg-emerald-50 text-emerald-700"],
  print_failed: ["Print problem", "bg-rose-50 text-rose-700"],
  refunded: ["Refunded", "bg-slate-100 text-slate-600"],
  expired: ["Expired (not paid)", "bg-slate-100 text-slate-600"],
};
const printState = (o) => (o.collectedAt ? "collected" : o.status);
const paise = (p) => `₹${(Number(p || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const rupees = (r) => `₹${Number(r || 0).toLocaleString("en-IN")}`;
const phoneText = (p) => (p ? `+${p.slice(0, 2)} ${p.slice(2, 7)} ${p.slice(7)}` : "—");
const wa = (mobile) => { const d = String(mobile || "").replace(/\D/g, ""); return d.length === 10 ? `91${d}` : d || null; };

// Each row: { kind: 'service' | 'print', id, at, needsWork, unpaid, done, search, ... }
const TABS = [
  ["To do", (r) => r.needsWork],
  ["Services", (r) => r.kind === "service"],
  ["Prints", (r) => r.kind === "print"],
  ["Not paid", (r) => r.unpaid],
  ["All", () => true],
];

export default function AdminWhatsAppOrders() {
  const [apps, setApps] = useState([]);
  const [pays, setPays] = useState({});
  const [prints, setPrints] = useState([]);
  const [printError, setPrintError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("To do");
  const [q, setQ] = useState("");

  const loadServices = async () => {
    const [a, p] = await Promise.all([backend.entities.Application.list("-created_date", 300), backend.entities.Payment.list("-created_date", 300)]);
    setApps(a.filter((x) => x.source === "whatsapp" || x.source === "instagram"));
    setPays(Object.fromEntries(p.map((x) => [x.application_id, x])));
  };
  const loadPrints = async () => {
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/whatsapp?admin=prints", { headers: { Authorization: `Bearer ${data?.session?.access_token || ""}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Could not load print orders");
    setPrints(j.orders || []); setPrintError("");
  };
  const loadAll = () => Promise.all([
    loadServices().catch(() => {}),
    loadPrints().catch((e) => setPrintError(e.message)),
  ]);
  useEffect(() => {
    loadAll().finally(() => setLoading(false));
    const t = setInterval(() => loadPrints().catch(() => {}), 30000);
    const o1 = backend.entities.Application.subscribe(() => loadServices().catch(() => {}));
    const o2 = backend.entities.Payment.subscribe(() => loadServices().catch(() => {}));
    return () => { clearInterval(t); o1 && o1(); o2 && o2(); };
  }, []);

  const rows = useMemo(() => {
    const s = apps.map((a) => {
      const p = pays[a.id];
      return {
        kind: "service", id: a.id, at: a.created_date, a, p,
        unpaid: a.status === "Draft",
        needsWork: a.status !== "Draft" && !["Completed", "Rejected", "Cancelled"].includes(a.status),
        search: [a.reference, a.customer_name, a.customer_mobile, a.service_name].join(" "),
      };
    });
    const pr = prints.map((o) => {
      const st = printState(o);
      return {
        kind: "print", id: o.code, at: o.createdAt, o, st,
        unpaid: ["pending_payment", "on_hold"].includes(st),
        needsWork: ["paid", "printing", "print_failed"].includes(st),
        search: [o.code, o.name, o.phone, o.shop, o.filename].join(" "),
      };
    });
    return [...s, ...pr].sort((x, y) => new Date(y.at) - new Date(x.at));
  }, [apps, pays, prints]);

  const counts = useMemo(() => Object.fromEntries(TABS.map(([n, fn]) => [n, rows.filter(fn).length])), [rows]);
  const fn = TABS.find(([n]) => n === tab)[1];
  const needle = q.toLowerCase().replace(/\s+/g, "");
  const list = rows.filter(fn).filter((r) => !needle || r.search.toLowerCase().replace(/\s+/g, "").includes(needle));

  const today = new Date().toDateString();
  const todayCount = rows.filter((r) => !r.unpaid && r.st !== "expired" && new Date(r.at).toDateString() === today).length;
  const paidTotal =
    apps.reduce((t, a) => t + (pays[a.id]?.status === "Paid" ? Number(pays[a.id].total || 0) * 100 : 0), 0) +
    prints.filter((o) => !["pending_payment", "on_hold", "expired", "refunded"].includes(o.status) && !o.isTest).reduce((t, o) => t + (o.amount || 0), 0);

  return (
    <AdminLayout
      title="WhatsApp & Instagram orders"
      action={<div className="flex gap-2"><Link to="/admin-whatsapp-chats" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-emerald-700"><MessageCircle className="h-4 w-4" /> Chats</Link><InstagramMenuButton /><button type="button" onClick={() => { setLoading(true); loadAll().finally(() => setLoading(false)); }} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-navy"><RefreshCw className="h-4 w-4" /> Refresh</button></div>}
    >
      <div className="mb-3 grid grid-cols-3 gap-2">
        <Stat label="Paid today" value={todayCount} />
        <Stat label="To do" value={counts["To do"] || 0} />
        <Stat label="Paid total" value={paise(paidTotal)} />
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 shadow-card">
        <Search className="h-5 w-5 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reference, name, number, service or file" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
        {TABS.map(([n]) => (
          <button key={n} onClick={() => setTab(n)} className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${tab === n ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"}`}>
            {n} ({counts[n]})
          </button>
        ))}
      </div>
      {printError && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Print orders could not load right now ({printError}). Service orders are shown.</p>}

      <div className="mt-4 space-y-2.5">
        {loading ? (
          <InlineLoader />
        ) : list.length === 0 ? (
          <EmptyState icon={MessageCircle} title="No WhatsApp or Instagram orders here" description="Service orders and print orders customers place on the DocuFast WhatsApp number or in Instagram DMs show up here." />
        ) : (
          list.map((r) => (r.kind === "service" ? <ServiceCard key={"s" + r.id} a={r.a} p={r.p} /> : <PrintCard key={"p" + r.id} o={r.o} st={r.st} />))
        )}
      </div>
    </AdminLayout>
  );
}

function Kind({ print }) {
  return print
    ? <span className="inline-flex items-center gap-1 rounded bg-[#FFF4DC] px-1.5 py-0.5 text-[10px] font-bold text-[#9A5B00]"><Printer className="h-3 w-3" /> PRINT</span>
    : <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700"><FileText className="h-3 w-3" /> SERVICE</span>;
}

const INSTAGRAM_INBOX = "https://www.instagram.com/direct/inbox/";

function Channel({ instagram }) {
  return instagram
    ? <span className="rounded bg-pink-50 px-1.5 py-0.5 text-[10px] font-bold text-pink-700">INSTAGRAM</span>
    : null;
}

function ChatButton({ phone, instagram }) {
  if (instagram) {
    return (
      <a href={INSTAGRAM_INBOX} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1.5 rounded-full bg-pink-50 px-3 py-1.5 text-xs font-semibold text-pink-700">
        <MessageCircle className="h-3.5 w-3.5" /> Reply on Instagram
      </a>
    );
  }
  if (!phone) return null;
  return (
    <a href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
      <MessageCircle className="h-3.5 w-3.5" /> Chat on WhatsApp
    </a>
  );
}

function ServiceCard({ a, p }) {
  const instagram = a.source === "instagram";
  const phone = (!instagram && a.form_data?.whatsapp) || wa(a.customer_mobile);
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-mono text-xs font-semibold text-navy">{a.reference} <Kind /><Channel instagram={instagram} /></span>
        <StatusBadge status={a.status} />
      </div>
      <h3 className="mt-1.5 font-heading text-sm font-semibold text-foreground">{a.service_name}</h3>
      <p className="text-xs text-foreground">{a.customer_name} · {phoneText(phone)}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {p?.status === "Paid" ? <span className="font-semibold text-emerald-700">Paid {rupees(p.total)}</span> : <span className="font-semibold text-amber-700">Payment: {p?.status || "—"}</span>} · {when(a.created_date)}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <ChatButton phone={phone} instagram={instagram} />
        <Link to={`/admin-orders/${a.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-navy px-3 py-1.5 text-xs font-semibold text-white">Open order</Link>
      </div>
    </div>
  );
}

function PrintCard({ o, st }) {
  const [label, tone] = PRINT_STATUS[st] || [o.status, "bg-slate-100 text-slate-600"];
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-mono text-xs font-semibold text-navy">{o.code} <Kind print /><Channel instagram={o.channel === "instagram"} />{o.isTest && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">TEST</span>}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}>{label}</span>
      </div>
      <h3 className="mt-1.5 truncate font-heading text-sm font-semibold text-foreground">{o.filename || "Document"}</h3>
      <p className="text-xs text-foreground">
        {o.pages} page{o.pages > 1 ? "s" : ""} × {o.copies} · {o.colorMode === "color" ? "Colour" : "B&W"} · {o.duplex ? "Both sides" : "One side"}{o.paper === "glossy" ? " · Glossy paper" : ""} · <span className="font-semibold">{paise(o.amount)}</span>
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{o.name || "Customer"} · {phoneText(o.phone)} · {o.shop || "—"}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">Ordered {when(o.createdAt)}{o.printedAt ? ` · Printed ${when(o.printedAt)}` : ""}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <ChatButton phone={o.phone} instagram={o.channel === "instagram"} />
        <a href={`${PRINT_BASE}/status.html?code=${encodeURIComponent(o.code)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-navy">
          <ExternalLink className="h-3.5 w-3.5" /> Order status
        </a>
      </div>
    </div>
  );
}

// Sets the Instagram chat's 4 starter questions and fixed menu (once, after Instagram is set up).
function InstagramMenuButton() {
  const [state, setState] = useState("");
  const run = async () => {
    setState("…");
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/instagram?admin=profile", { method: "POST", headers: { Authorization: `Bearer ${data?.session?.access_token || ""}` } });
      const j = await r.json().catch(() => ({}));
      setState(r.ok ? "Menu set ✓" : j.error || "Could not set it");
    } catch { setState("Could not set it"); }
  };
  return (
    <button type="button" onClick={run} title="Set the Instagram chat's starter questions and menu" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-semibold text-pink-700">
      {state || "Set Instagram menu"}
    </button>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-border bg-white p-3 shadow-card">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-heading text-base font-extrabold text-navy">{value}</p>
    </div>
  );
}
