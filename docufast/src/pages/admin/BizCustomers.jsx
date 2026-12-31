import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Tabs, SearchBox, Toolbar, Empty } from "@/components/admin/ui";
import { Users, MessageCircle, Plus, GitMerge } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { rupee, fmtDate, phone10 } from "@/lib/biz";
import { CustomerFields, EMPTY_CUSTOMER } from "@/components/biz/Pickers";

// Counter customers (from the old CRM and new bills): search, open one to see every bill,
// and fix the duplicates the import marked ("Needs review").
export default function BizCustomers() {
  const { can } = useStaffAccess();
  const hidePhone = !can("customers", "act") && !can("crm", "act");
  const [rows, setRows] = useState(null);
  const [bills, setBills] = useState([]);
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);

  async function load() {
    const [c, b] = await Promise.all([
      supabase.from("biz_customers").select("*").order("name").limit(5000),
      supabase.from("biz_invoices").select("id,customer_id,invoice_number,date,total_amount,status,document_type").order("date", { ascending: false }).limit(5000),
    ]);
    setRows(c.data || []); setBills(b.data || []);
  }
  useEffect(() => { load(); }, []);

  const byCust = useMemo(() => {
    const m = {};
    for (const b of bills) { if (b.document_type !== "invoice" || b.status === "cancelled") continue; (m[b.customer_id] ||= []).push(b); }
    return m;
  }, [bills]);
  const review = (rows || []).filter((r) => r.review_note);
  const list = (tab === "review" ? review : rows || []).filter((r) => {
    const s = q.trim().toLowerCase();
    return !s || r.name.toLowerCase().includes(s) || (r.phone || "").includes(phone10(s) || s);
  });
  const repeat = (rows || []).filter((r) => (byCust[r.id] || []).length > 1).length;

  const merge = async (keep, drop) => {
    if (!(await dfConfirm(`Merge "${drop.name}" into "${keep.name}"? All of ${drop.name}'s bills move to ${keep.name}, and the extra record is removed.`))) return;
    const { error } = await supabase.rpc("biz_merge_customers", { keep_id: keep.id, drop_id: drop.id });
    if (error) return dfAlert(error.message);
    load();
  };
  const notDup = async (r) => {
    const { error } = await supabase.from("biz_customers").update({ review_note: null }).eq("id", r.id);
    if (error) return dfAlert(error.message);
    load();
  };
  const [editing, setEditing] = useState(null);
  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editing.name.trim()) return;
    const { error } = await supabase.from("biz_customers").update(clean(editing)).eq("id", editing.id);
    if (error) return dfAlert(error.message);
    setEditing(null); load();
  };
  const [adding, setAdding] = useState(null);
  const add = () => setAdding({ ...EMPTY_CUSTOMER });
  const clean = (c) => ({ name: c.name.trim(), phone: phone10(c.phone) || null, email: c.email || null, company: c.company || null, address: c.address || null, city: c.city || null, state: c.state || null, gst_number: c.gst_number || null, status: c.status || "active", notes: c.notes || null, customer_type: c.customer_type === "business" ? "business" : "individual", payment_terms: c.customer_type === "business" ? c.payment_terms || "Due on receipt" : null });
  const saveNew = async (e) => {
    e.preventDefault();
    if (!adding.name.trim()) return dfAlert(adding.customer_type === "business" ? "Add the contact person's name." : "Add the customer's name.");
    if (adding.customer_type === "business" && !String(adding.company || "").trim()) return dfAlert("Add the business name.");
    const dup = phone10(adding.phone) && (rows || []).find((r) => phone10(r.phone) === phone10(adding.phone));
    if (dup && !(await dfConfirm(`${dup.name} already has this phone number. Add another customer with it anyway?`))) return;
    const { error } = await supabase.from("biz_customers").insert(clean(adding));
    if (error) return dfAlert(error.message);
    setAdding(null); load();
  };

  return (
    <AdminLayout title="Counter customers" subtitle="Everyone billed at the counter, from the old CRM and new bills." wide
      action={can("crm", "act") && <button type="button" onClick={add} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Add customer</button>}>
      <Toolbar>
        <Tabs value={tab} onChange={setTab} items={[["all", "All", rows?.length], ["review", "Needs review", review.length]]} />
        <SearchBox value={q} onChange={setQ} placeholder="Name or phone" />
      </Toolbar>
      {adding && (
        <Card title="Add a customer" className="mt-3">
          <form onSubmit={saveNew}>
            <CustomerFields value={adding} onChange={setAdding} />
            <div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setAdding(null)} className="h-11 rounded-xl border border-border px-4 text-sm font-bold text-navy">Cancel</button><button className="h-11 rounded-xl bg-navy px-4 text-sm font-bold text-white">Save customer</button></div>
          </form>
        </Card>
      )}
      {tab === "all" && rows && <p className="mt-2 text-xs text-muted-foreground">{repeat} customers came back more than once.</p>}
      <Card flush className="mt-3">
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : list.length === 0 ? (
          <Empty icon={Users} title={tab === "review" ? "Nothing to review" : "No customers found"} text={tab === "review" ? "All duplicates are sorted." : ""} />
        ) : (
          <ul className="divide-y divide-border">
            {list.slice(0, 400).map((r) => {
              const b = byCust[r.id] || [];
              const spent = b.reduce((s, x) => s + Number(x.total_amount), 0);
              const twins = r.review_note ? (rows || []).filter((o) => o.id !== r.id && o.phone && o.phone === r.phone) : [];
              return (
                <li key={r.id} className="px-4 py-3">
                  <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="flex w-full flex-wrap items-center gap-3 text-left" aria-expanded={open === r.id}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy/5 text-xs font-extrabold text-navy">{r.name.slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-navy">{r.customer_type === "business" && r.company ? r.company : r.name}</span><span className="block text-xs text-muted-foreground">{r.customer_type === "business" && r.company ? `${r.name} · ` : ""}{hidePhone ? "Phone hidden" : r.phone || "No phone"}{r.customer_type !== "business" && r.company ? ` · ${r.company}` : ""}</span></span>
                    {r.customer_type === "business" && <Badge tone="gold">B2B</Badge>}
                    {r.review_note && <Badge tone="amber">Needs review</Badge>}
                    <span className="text-right text-sm"><span className="block font-bold tabular-nums">{rupee(spent)}</span><span className="block text-xs text-muted-foreground">{b.length} bill{b.length === 1 ? "" : "s"}</span></span>
                  </button>
                  {open === r.id && (
                    <div className="mt-3 space-y-3 rounded-xl bg-secondary/60 p-3">
                      {r.review_note && (
                        <div className="rounded-lg bg-[#FFF6DE] p-3 text-sm">
                          <p className="font-bold text-[#7A5200]">{r.review_note}</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {can("crm", "manage") && twins.map((t) => <button key={t.id} type="button" onClick={() => merge(r, t)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy px-3 text-xs font-bold text-white"><GitMerge className="h-3.5 w-3.5" /> Merge {t.name} into this</button>)}
                            {can("crm", "act") && <button type="button" onClick={() => notDup(r)} className="h-9 rounded-lg border border-border bg-white px-3 text-xs font-bold text-navy">Different people, keep both</button>}
                          </div>
                        </div>
                      )}
                      {editing?.id === r.id && (
                        <form onSubmit={saveEdit} className="rounded-lg bg-white p-3">
                          <CustomerFields value={editing} onChange={setEditing} />
                          <div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">Cancel</button><button className="h-9 rounded-lg bg-navy px-3 text-xs font-bold text-white">Save</button></div>
                        </form>
                      )}
                      {(r.address || r.city) && <p className="text-sm text-muted-foreground">{[r.address, r.city, r.state].filter(Boolean).join(", ")}</p>}{r.email && <p className="text-sm text-muted-foreground">{r.email}</p>}
                      {r.notes && <p className="text-sm text-navy">{r.notes}</p>}
                      {b.length > 0 && <p className="text-xs text-muted-foreground">Last bill {fmtDate(b[0].date)} · {b.length} bill{b.length === 1 ? "" : "s"} · {rupee(spent)} in all</p>}
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/admin-bills/new?customer=${r.id}`} className="inline-flex h-9 items-center rounded-lg bg-navy px-3 text-xs font-bold text-white">New bill</Link>
                        {can("crm", "act") && <button type="button" onClick={() => setEditing({ ...EMPTY_CUSTOMER, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ""])) })} className="inline-flex h-9 items-center rounded-lg border border-border bg-white px-3 text-xs font-bold text-navy">Edit details</button>}
                        {!hidePhone && r.phone && <a href={`https://wa.me/91${phone10(r.phone)}`} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
                      </div>
                      {b.length > 0 && (
                        <ul className="divide-y divide-border rounded-lg bg-white">
                          {b.slice(0, 50).map((x) => <li key={x.id}><Link to={`/admin-bills/${x.id}`} className="flex justify-between px-3 py-2 text-sm hover:bg-secondary"><span className="font-bold text-blue-700">{x.invoice_number}</span><span className="text-muted-foreground">{fmtDate(x.date)}</span><span className="font-semibold tabular-nums">{rupee(x.total_amount)}</span></Link></li>)}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </AdminLayout>
  );
}
