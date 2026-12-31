import React, { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Card, StatGrid, Stat, Empty } from "@/components/admin/ui";
import { Wallet, Plus } from "lucide-react";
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
