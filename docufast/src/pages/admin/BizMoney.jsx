import React, { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, StatGrid, Stat, Empty } from "@/components/admin/ui";
import { Wallet, Plus, Truck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { rupee, fmtDate, todayISO } from "@/lib/biz";

const EXP_CATS = [["rent", "Rent"], ["utilities", "Electricity, internet, phone"], ["supplies", "Paper, ink, supplies"], ["equipment", "Equipment"], ["salary", "Salary"], ["marketing", "Marketing"], ["travel", "Travel"], ["maintenance", "Repairs"], ["other", "Other"]];
const inp = "h-11 rounded-xl border border-border bg-white px-3 text-base font-medium";

/* ---------------------------- Expenses ---------------------------- */
export function BizExpenses() {
  const { can } = useStaffAccess();
  const [rows, setRows] = useState(null);
  const [f, setF] = useState(null);
  useEffect(() => { if (f) window.scrollTo({ top: 0, behavior: "smooth" }); }, [f?.id, !!f]);
  const load = () => supabase.from("biz_expenses").select("*").order("date", { ascending: false }).limit(2000).then(({ data }) => setRows(data || []));
  useEffect(() => { load(); }, []);
  const month = todayISO().slice(0, 7);
  const thisMonth = (rows || []).filter((r) => String(r.date).startsWith(month));
  const save = async (e) => {
    e.preventDefault();
    const row = { title: f.title.trim(), category: f.category, amount: Number(f.amount) || 0, date: f.date, payment_method: f.payment_method, notes: f.notes || null };
    if (!row.title || !row.amount) return dfAlert("Add what it was for and the amount.");
    const { error } = f.id ? await supabase.from("biz_expenses").update(row).eq("id", f.id) : await supabase.from("biz_expenses").insert(row);
    if (error) return dfAlert(error.message);
    setF(null); load();
  };
  const del = async (r) => {
    if (!(await dfConfirm(`Delete the expense "${r.title}" (${rupee(r.amount)})?`))) return;
    const { error } = await supabase.from("biz_expenses").delete().eq("id", r.id);
    if (error) return dfAlert(error.message);
    load();
  };
  return (
    <AdminLayout title="Expenses" subtitle="Rent, bills, supplies and other money going out. Used for your real profit." wide
      action={can("money", "act") && <button type="button" onClick={() => setF({ title: "", category: "utilities", amount: "", date: todayISO(), payment_method: "upi", notes: "" })} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Add expense</button>}>
      <StatGrid className="mb-4">
        <Stat label="This month" value={rows ? rupee(thisMonth.reduce((s, r) => s + Number(r.amount), 0)) : "…"} icon={Wallet} tone="red" />
        <Stat label="Entries this month" value={rows ? thisMonth.length : "…"} />
        <Stat label="All time" value={rows ? rupee(rows.reduce((s, r) => s + Number(r.amount), 0)) : "…"} tone="slate" />
        <Stat label="Biggest group" value={rows && rows.length ? (EXP_CATS.find((c) => c[0] === Object.entries(rows.reduce((m, r) => ((m[r.category] = (m[r.category] || 0) + Number(r.amount)), m), {})).sort((a, b) => b[1] - a[1])[0][0]) || [, "Other"])[1] : "—"} tone="gold" />
      </StatGrid>
      {f && (
        <Card title={f.id ? "Edit expense" : "Add an expense"} className="mb-4">
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-navy sm:col-span-2">What for<input className={inp} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="December electricity bill" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Amount (₹)<input className={inp} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Group<select className={inp} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{EXP_CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Date<input type="date" className={inp} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Paid by<select className={inp} value={f.payment_method} onChange={(e) => setF({ ...f, payment_method: e.target.value })}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option></select></label>
            <div className="flex justify-end gap-2 sm:col-span-3"><button type="button" onClick={() => setF(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-bold text-navy">Cancel</button><button className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white">Save</button></div>
          </form>
        </Card>
      )}
      <Card flush>
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <Empty icon={Wallet} title="No expenses yet" /> : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-secondary/50">
                <div onClick={() => can("money", "act") && setF({ ...r })} className={`min-w-0 flex-1 ${can("money", "act") ? "cursor-pointer" : ""}`}><p className="truncate text-sm font-bold text-navy">{r.title}</p><p className="text-xs text-muted-foreground">{fmtDate(r.date)} · {EXP_CATS.find((c) => c[0] === r.category)?.[1] || "Other"} · {String(r.payment_method || "").replace("_", " ")}</p></div>
                <span className="font-extrabold tabular-nums text-red-700">−{rupee(r.amount)}</span>
                {can("money", "act") && <button type="button" onClick={() => setF({ ...r })} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">Edit</button>}
                {can("money", "manage") && <button type="button" onClick={() => del(r)} className="h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700">Delete</button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AdminLayout>
  );
}

/* ---------------------------- Courier parcels ---------------------------- */
const COURIERS = [["india_post", "India Post"], ["dtdc", "DTDC"], ["bluedart", "Blue Dart"], ["delhivery", "Delhivery"], ["professional_couriers", "Professional"], ["other", "Other"]];
const SHIP = [["booked", "Booked", "sky"], ["in_transit", "On the way", "amber"], ["out_for_delivery", "Out for delivery", "violet"], ["delivered", "Delivered", "green"], ["returned", "Returned", "red"]];
export function BizParcels() {
  const { can } = useStaffAccess();
  const [rows, setRows] = useState(null);
  const [f, setF] = useState(null);
  useEffect(() => { if (f) window.scrollTo({ top: 0, behavior: "smooth" }); }, [f?.id, !!f]);
  const load = () => supabase.from("biz_shipments").select("*").order("created_date", { ascending: false }).limit(2000).then(({ data }) => setRows(data || []));
  useEffect(() => { load(); }, []);
  const save = async (e) => {
    e.preventDefault();
    const row = { courier: f.courier, tracking_number: f.tracking_number || null, customer_name: f.customer_name || null, customer_phone: f.customer_phone || null, invoice_number: f.invoice_number || null, status: f.status, booked_date: f.booked_date || todayISO(), notes: f.notes || null };
    if (!f.id) row.dfi_barcode = "DFI" + Date.now().toString(36).toUpperCase();
    const { error } = f.id ? await supabase.from("biz_shipments").update(row).eq("id", f.id) : await supabase.from("biz_shipments").insert(row);
    if (error) return dfAlert(error.message);
    setF(null); load();
  };
  const setStatus = async (r, status) => {
    const { error } = await supabase.from("biz_shipments").update({ status, delivered_date: status === "delivered" ? todayISO() : r.delivered_date }).eq("id", r.id);
    if (error) return dfAlert(error.message);
    load();
  };
  return (
    <AdminLayout title="Courier parcels" subtitle="Documents sent by India Post and couriers from the counter." wide
      action={can("orders", "act") && <button type="button" onClick={() => setF({ courier: "india_post", status: "booked", booked_date: todayISO() })} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Book a parcel</button>}>
      {f && (
        <Card title={f.id ? "Edit parcel" : "Book a parcel"} className="mb-4">
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Courier<select className={inp} value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })}>{COURIERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Tracking number<input className={inp} value={f.tracking_number || ""} onChange={(e) => setF({ ...f, tracking_number: e.target.value.toUpperCase() })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Bill number (optional)<input className={inp} value={f.invoice_number || ""} onChange={(e) => setF({ ...f, invoice_number: e.target.value.toUpperCase() })} placeholder="DF-0142" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Customer<input className={inp} value={f.customer_name || ""} onChange={(e) => setF({ ...f, customer_name: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Phone<input className={inp} inputMode="tel" value={f.customer_phone || ""} onChange={(e) => setF({ ...f, customer_phone: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Booked on<input type="date" className={inp} value={f.booked_date || ""} onChange={(e) => setF({ ...f, booked_date: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Status<select className={inp} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{SHIP.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy sm:col-span-2">Notes<input className={inp} value={f.notes || ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
            <div className="flex justify-end gap-2 sm:col-span-3"><button type="button" onClick={() => setF(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-bold text-navy">Cancel</button><button className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white">Save</button></div>
          </form>
        </Card>
      )}
      <Card flush>
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <Empty icon={Truck} title="No parcels yet" /> : (
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const st = SHIP.find((s) => s[0] === r.status) || SHIP[0];
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-secondary/50">
                  <div onClick={() => can("orders", "act") && setF({ ...r })} className={`min-w-0 flex-1 ${can("orders", "act") ? "cursor-pointer" : ""}`}><p className="truncate text-sm font-bold text-navy">{r.customer_name || "Parcel"} {r.invoice_number && <span className="text-xs font-semibold text-muted-foreground">· {r.invoice_number}</span>}</p><p className="text-xs text-muted-foreground">{COURIERS.find((c) => c[0] === r.courier)?.[1] || r.courier} · {r.tracking_number || "no tracking number"} · booked {fmtDate(r.booked_date)}</p></div>
                  <Badge tone={st[2]}>{st[1]}</Badge>
                  {can("orders", "act") && r.status !== "delivered" && r.status !== "returned" && (
                    <select aria-label="Change status" value={r.status} onChange={(e) => setStatus(r, e.target.value)} className="h-9 rounded-lg border border-border bg-white px-2 text-xs font-bold">{SHIP.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  )}
                  {can("orders", "act") && <button type="button" onClick={() => setF({ ...r })} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">Edit</button>}
                  {r.courier === "india_post" && r.tracking_number && <a className="text-xs font-bold text-blue-700 underline" href={`https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx`} target="_blank" rel="noopener">Track</a>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </AdminLayout>
  );
}
