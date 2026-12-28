import React, { useEffect, useMemo, useState } from "react";
import { Inbox, Phone, MessageCircle, Search, Check, Trash2 } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import { SkeletonList } from "@/components/loaders";
import { backend } from "@/api/backend";
import { dfConfirm } from "@/lib/dialog";
import { cn } from "@/lib/utils";

const STATUS = {
  new: { label: "New", cls: "bg-gold text-navy" },
  called: { label: "Called", cls: "bg-sky-100 text-sky-800" },
  done: { label: "Done", cls: "bg-emerald-100 text-emerald-800" },
  spam: { label: "Spam", cls: "bg-slate-200 text-slate-700" },
};
const TABS = [["new", "New"], ["called", "Called"], ["done", "Done"], ["all", "All"]];
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const digits = (p) => String(p || "").replace(/\D/g, "");

/** Call-back requests sent from the website's contact form. */
export default function AdminEnquiries() {
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("new");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  const load = () => backend.entities.Enquiry.list("-created_at", 300).then(setRows).catch((e) => { setRows([]); setErr(e.message); });
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => Object.fromEntries(TABS.map(([k]) => [k, (rows || []).filter((r) => k === "all" ? r.status !== "spam" : r.status === k).length])), [rows]);
  const shown = (rows || [])
    .filter((r) => (tab === "all" ? r.status !== "spam" : r.status === tab))
    .filter((r) => !q || [r.name, r.phone, r.email, r.service, r.message].filter(Boolean).join(" ").toLowerCase().includes(q.toLowerCase()));

  const setStatus = async (r, status) => {
    setRows((all) => all.map((x) => (x.id === r.id ? { ...x, status } : x)));
    try { await backend.entities.Enquiry.update(r.id, { status }); } catch (e) { setErr(e.message); load(); }
  };
  const remove = async (r) => {
    if (!(await dfConfirm(`Delete the enquiry from ${r.name}?`, { ok: "Delete", danger: true }))) return;
    try { await backend.entities.Enquiry.delete(r.id); setRows((all) => all.filter((x) => x.id !== r.id)); } catch (e) { setErr(e.message); }
  };

  return (
    <AdminLayout title="Enquiries" subtitle="Call-back requests from the website's contact form">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-xl bg-white p-1 shadow-card">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={cn("rounded-lg px-3 py-1.5 text-xs font-bold", tab === k ? "bg-navy text-white" : "text-muted-foreground hover:text-navy")}>
              {label} <span className="opacity-70">{rows ? counts[k] : ""}</span>
            </button>
          ))}
        </div>
        <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 shadow-card">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone or service" className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>
      {err && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{err}</p>}

      {!rows ? <SkeletonList count={3} /> : shown.length === 0 ? (
        <EmptyState icon={Inbox} title={tab === "new" ? "No new enquiries" : "Nothing here"} description="Enquiries sent from docufastindia.com appear here." />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {shown.map((r) => {
            const st = STATUS[r.status] || STATUS.new;
            const tel = digits(r.phone);
            return (
              <article key={r.id} className="rounded-2xl border border-border bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy">{r.name}</p>
                    <p className="text-xs text-muted-foreground">{r.phone}{r.email ? ` · ${r.email}` : ""}</p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", st.cls)}>{st.label}</span>
                </div>
                {r.service && <p className="mt-2 text-xs font-semibold text-navy">Needs: {r.service}</p>}
                {r.message && <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{r.message}</p>}
                <p className="mt-2 text-[11px] text-muted-foreground">{when(r.created_at)} · {r.source}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`tel:+${tel}`} onClick={() => r.status === "new" && setStatus(r, "called")} className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3 py-2 text-xs font-bold text-white"><Phone className="h-3.5 w-3.5" /> Call</a>
                  <a href={`https://wa.me/${tel}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
                  {r.status !== "done" && <button type="button" onClick={() => setStatus(r, "done")} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-bold text-navy"><Check className="h-3.5 w-3.5" /> Mark done</button>}
                  {r.status !== "spam" && <button type="button" onClick={() => setStatus(r, "spam")} className="rounded-xl border border-border px-3 py-2 text-xs font-bold text-muted-foreground">Spam</button>}
                  <button type="button" onClick={() => remove(r)} aria-label="Delete" className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AdminLayout>
  );
}
