import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import AdminLayout from "@/components/AdminLayout";
import { Card, StatGrid, Stat, Empty, Tabs, Badge } from "@/components/admin/ui";
import { ChevronLeft, ChevronRight, IndianRupee, ShoppingBag, TrendingDown, TrendingUp, Wallet, Users, Printer, Download, FileText } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { rupee, fmtDate } from "@/lib/biz";
import { loadMoney, isRevenue, summarize, billCosts, ymd, inRange, monthRange, weekRange, monthLabel } from "@/lib/bizCalc";

const r0 = (n) => rupee(Math.round(Number(n) || 0));
const NAVY = "#0B2A5B", RED = "#DC2626", GREEN = "#15803D", GOLD = "#F5A623";
const PRINT_CSS = `@media print { aside, nav, .no-print, header button { display: none !important; } body { background: #fff; } .print-wide { padding: 0 !important; } @page { size: A4; margin: 10mm; } }`;

function useMoney() {
  const [d, setD] = useState(null);
  useEffect(() => { loadMoney().then(setD); }, []);
  return d;
}
const shift = (d, months) => new Date(d.getFullYear(), d.getMonth() + months, 1);
function MonthNav({ cursor, setCursor }) {
  const cur = ymd(cursor).slice(0, 7) === ymd(new Date()).slice(0, 7);
  return (
    <div className="no-print flex items-center gap-2">
      <button type="button" aria-label="Previous month" onClick={() => setCursor(shift(cursor, -1))} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-navy"><ChevronLeft className="h-4 w-4" /></button>
      <span className="flex h-10 min-w-[150px] items-center justify-center rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy">{monthLabel(cursor)}</span>
      <button type="button" aria-label="Next month" disabled={cur} onClick={() => setCursor(shift(cursor, 1))} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-navy disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
      {!cur && <button type="button" onClick={() => setCursor(new Date())} className="h-10 rounded-xl px-3 text-sm font-bold text-blue-700">This month</button>}
    </div>
  );
}
function MoneyChart({ data, height = 280 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F2" vertical={false} />
        <XAxis dataKey="label" fontSize={12} tick={{ fill: "#6B7896" }} axisLine={false} tickLine={false} />
        <YAxis fontSize={12} tick={{ fill: "#6B7896" }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} width={48} />
        <Tooltip formatter={(v, n) => [r0(v), n]} contentStyle={{ borderRadius: 10, border: "1px solid #E3E8F2", fontSize: 13 }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="revenue" name="Revenue" fill={NAVY} radius={[4, 4, 0, 0]} />
        <Bar dataKey="expense" name="Expenses" fill={RED} radius={[4, 4, 0, 0]} />
        {data[0]?.profit !== undefined && <Bar dataKey="profit" name="Profit" fill={GOLD} radius={[4, 4, 0, 0]} />}
      </BarChart>
    </ResponsiveContainer>
  );
}
function monthsSeries(d, end, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const m = shift(end, i - (n - 1)); const [a, b] = monthRange(m);
    const s = summarize(d.bills.filter((x) => isRevenue(x) && inRange(x.date, a, b)), d.expenses.filter((e) => inRange(e.date, a, b)), d.pmap);
    return { label: m.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), revenue: Math.round(s.revenue), expense: Math.round(s.expenses), profit: Math.round(s.profit) };
  });
}

/* ---------------- Counter dashboard: pick any day ---------------- */
export function BizCounterDashboard() {
  const d = useMoney();
  const navigate = useNavigate();
  const { isOwner, can } = useStaffAccess();
  const seeProfit = isOwner || can("money", "manage");
  const [day, setDay] = useState(ymd(new Date()));
  const [chartEnd, setChartEnd] = useState(new Date());
  const [customers, setCustomers] = useState(null);
  useEffect(() => { supabase.from("biz_customers").select("id", { count: "exact", head: true }).then(({ count }) => setCustomers(count ?? 0)); }, []);
  const v = useMemo(() => {
    if (!d) return null;
    const rev = d.bills.filter(isRevenue);
    const now = new Date(); const [ma, mb] = monthRange(now); const [wa, wb] = weekRange(now);
    const dayBills = rev.filter((b) => b.date === day);
    return {
      dayBills, daySum: summarize(dayBills, d.expenses.filter((e) => e.date === day), d.pmap),
      week: summarize(rev.filter((b) => inRange(b.date, wa, wb)), [], d.pmap),
      month: summarize(rev.filter((b) => inRange(b.date, ma, mb)), d.expenses.filter((e) => inRange(e.date, ma, mb)), d.pmap),
      chart: monthsSeries(d, chartEnd),
    };
  }, [d, day, chartEnd]);
  const today = ymd(new Date());
  const stepDay = (n) => { const x = new Date(day + "T00:00:00"); x.setDate(x.getDate() + n); setDay(ymd(x)); };
  const atChartNow = ymd(chartEnd).slice(0, 7) === today.slice(0, 7);

  return (
    <AdminLayout title="Counter dashboard" subtitle="Pick any day to see its bills, revenue, expenses and net profit." wide
      action={(
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Previous day" onClick={() => stepDay(-1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-navy"><ChevronLeft className="h-4 w-4" /></button>
          <input type="date" aria-label="Day" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="h-10 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy" />
          <button type="button" aria-label="Next day" disabled={day >= today} onClick={() => stepDay(1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-navy disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
          {day !== today && <button type="button" onClick={() => setDay(today)} className="h-10 rounded-xl bg-navy px-3 text-sm font-bold text-white">Today</button>}
        </div>
      )}>
      <StatGrid className="mb-4 lg:grid-cols-5">
        <Stat label={day === today ? "Today's revenue" : "Day revenue"} value={v ? r0(v.daySum.revenue) : "…"} icon={IndianRupee} tone="green" hint={v ? `${v.dayBills.length} bill${v.dayBills.length === 1 ? "" : "s"}` : ""} />
        <Stat label="Bills" value={v ? v.dayBills.length : "…"} icon={ShoppingBag} />
        <Stat label="Day expenses" value={v ? r0(v.daySum.expenses) : "…"} icon={TrendingDown} tone="red" />
        {seeProfit && <Stat label="Net profit" value={v ? r0(v.daySum.profit) : "…"} icon={Wallet} tone={v && v.daySum.profit < 0 ? "red" : "gold"} hint={v ? `${v.daySum.margin}% margin` : ""} />}
        <Stat label="Customers" value={customers ?? "…"} icon={Users} tone="sky" to="/admin-customers" />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card title={day === today ? "Today's bills" : `Bills on ${fmtDate(day)}`} action={<Link to="/admin-bills" className="text-sm font-bold text-blue-700">All bills →</Link>} flush>
            {!v ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : v.dayBills.length === 0 ? <Empty icon={FileText} title="No bills on this day" /> : (
              <ul className="divide-y divide-border">
                {v.dayBills.map((b) => (
                  <li key={b.id}><button type="button" onClick={() => navigate(`/admin-bills/${b.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-secondary/50">
                    <span className="w-20 text-sm font-bold text-blue-700">{b.invoice_number}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">{b.customer_name || "Walk-in"}</span>
                    <Badge tone={b.status === "paid" ? "green" : "sky"}>{b.status === "paid" ? "Paid" : "Sent"}</Badge>
                    <span className="w-24 text-right font-bold tabular-nums">{r0(b.total_amount)}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Monthly revenue vs expenses" action={(
            <div className="flex gap-1">
              <button type="button" aria-label="Earlier months" onClick={() => setChartEnd(shift(chartEnd, -1))} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-secondary"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" aria-label="Later months" disabled={atChartNow} onClick={() => setChartEnd(shift(chartEnd, 1))} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-secondary disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          )}>
            {v ? <MoneyChart data={v.chart.map(({ profit: _p, ...x }) => x)} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
          </Card>
        </div>
        <div className="grid content-start gap-3">
          <Stat label="This week's revenue" value={v ? r0(v.week.revenue) : "…"} icon={TrendingUp} tone="green" hint="Monday to today" />
          <Stat label="This month's revenue" value={v ? r0(v.month.revenue) : "…"} icon={IndianRupee} tone="green" hint={v ? `${v.month.count} bills` : ""} />
          <Stat label="This month's expenses" value={v ? r0(v.month.expenses) : "…"} icon={TrendingDown} tone="red" to="/admin-expenses" />
          {seeProfit && <Stat label="This month's profit" value={v ? r0(v.month.profit) : "…"} icon={Wallet} tone={v && v.month.profit < 0 ? "red" : "gold"} hint={v ? `${v.month.margin}% margin` : ""} to="/admin-profit" />}
        </div>
      </div>
    </AdminLayout>
  );
}

/* ---------------- Profit: per bill, month by month ---------------- */
export function BizProfit() {
  const d = useMoney();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(new Date());
  const v = useMemo(() => {
    if (!d) return null;
    const [a, b] = monthRange(cursor);
    const bills = d.bills.filter((x) => isRevenue(x) && inRange(x.date, a, b));
    return { bills, sum: summarize(bills, d.expenses.filter((e) => inRange(e.date, a, b)), d.pmap) };
  }, [d, cursor]);
  const s = v?.sum;
  return (
    <AdminLayout title="Profit" subtitle="Each bill's profit after govt + agent fees, printing, postal and service fees, then the month's expenses." wide
      action={<button type="button" onClick={() => window.print()} disabled={!v?.bills.length} className="no-print inline-flex h-11 items-center gap-2 rounded-xl bg-[#F5A623] px-4 text-sm font-bold text-navy disabled:opacity-50"><Printer className="h-4 w-4" /> Print or save PDF</button>}>
      <style>{PRINT_CSS}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><MonthNav cursor={cursor} setCursor={setCursor} /><p className="hidden text-sm font-bold text-navy print:block">{monthLabel(cursor)}</p></div>
      <StatGrid className="mb-3">
        <Stat label="Revenue" value={s ? r0(s.revenue) : "…"} icon={IndianRupee} tone="green" hint={s ? `${s.count} bills` : ""} />
        <Stat label="Govt + agent fees" value={s ? r0(s.govt) : "…"} tone="slate" />
        <Stat label="Printing" value={s ? r0(s.printing) : "…"} tone="slate" />
        <Stat label="Postal" value={s ? r0(s.postal) : "…"} tone="slate" />
      </StatGrid>
      <StatGrid className="mb-4">
        <Stat label="Service fees" value={s ? r0(s.productFees) : "…"} tone="slate" />
        <Stat label="Month's expenses" value={s ? r0(s.expenses) : "…"} tone="red" to="/admin-expenses" />
        <Stat label="Net profit" value={s ? r0(s.profit) : "…"} icon={Wallet} tone={s && s.profit < 0 ? "red" : "gold"} hint={s ? `${s.margin}% margin` : ""} />
        <Stat label="Profit before expenses" value={s ? r0(s.profit + s.expenses) : "…"} tone="green" />
      </StatGrid>
      <Card title={`Profit per bill · ${monthLabel(cursor)}`} flush>
        {!v ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : v.bills.length === 0 ? <Empty icon={FileText} title="No bills this month" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Bill</th><th className="px-2 py-2">Customer</th><th className="px-2 py-2">Date</th><th className="px-2 py-2 text-right">Revenue</th><th className="px-2 py-2 text-right">Govt + agent</th><th className="px-2 py-2 text-right">Printing</th><th className="px-2 py-2 text-right">Postal</th><th className="px-2 py-2 text-right">Service fees</th><th className="px-4 py-2 text-right">Profit</th></tr></thead>
              <tbody>
                {v.bills.map((b) => {
                  const c = billCosts(b, d.pmap); const p = Number(b.total_amount) - c.total;
                  return (
                    <tr key={b.id} onClick={() => navigate(`/admin-bills/${b.id}`)} className="cursor-pointer border-t border-border hover:bg-secondary/50">
                      <td className="px-4 py-2.5 font-bold text-blue-700">{b.invoice_number}</td>
                      <td className="max-w-[200px] truncate px-2 py-2.5 font-semibold text-navy">{b.customer_name || "Walk-in"}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-muted-foreground">{fmtDate(b.date)}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{r0(b.total_amount)}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-red-700">{c.govt ? r0(c.govt) : "—"}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-red-700">{c.printing ? r0(c.printing) : "—"}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-red-700">{c.postal ? r0(c.postal) : "—"}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-red-700">{c.productFees ? r0(c.productFees) : "—"}</td>
                      <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${p < 0 ? "text-red-700" : "text-emerald-700"}`}>{r0(p)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="border-t-2 border-navy font-extrabold"><td className="px-4 py-2.5" colSpan={3}>Total ({v.bills.length} bills)</td><td className="px-2 py-2.5 text-right tabular-nums">{r0(s.revenue)}</td><td className="px-2 py-2.5 text-right tabular-nums">{r0(s.govt)}</td><td className="px-2 py-2.5 text-right tabular-nums">{r0(s.printing)}</td><td className="px-2 py-2.5 text-right tabular-nums">{r0(s.postal)}</td><td className="px-2 py-2.5 text-right tabular-nums">{r0(s.productFees)}</td><td className="px-4 py-2.5 text-right tabular-nums">{r0(s.profit + s.expenses)}</td></tr>
                <tr><td className="px-4 py-1.5 text-muted-foreground" colSpan={8}>Less the month's expenses</td><td className="px-4 py-1.5 text-right tabular-nums text-red-700">−{r0(s.expenses)}</td></tr>
                <tr className="font-extrabold"><td className="px-4 py-2.5" colSpan={8}>Net profit</td><td className={`px-4 py-2.5 text-right tabular-nums ${s.profit < 0 ? "text-red-700" : "text-emerald-700"}`}>{r0(s.profit)}</td></tr></tfoot>
            </table>
          </div>
        )}
      </Card>
    </AdminLayout>
  );
}

/* ---------------- Reports ---------------- */
const CAT_LABEL = { rent: "Rent", utilities: "Electricity, internet, phone", supplies: "Paper, ink, supplies", equipment: "Equipment", salary: "Salary", marketing: "Marketing", travel: "Travel", maintenance: "Repairs", other: "Other" };
function Bars({ rows, total, tone = NAVY }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing this month.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="flex justify-between gap-2"><span className="min-w-0 truncate font-semibold text-navy">{r.name}{r.q ? <span className="text-xs font-normal text-muted-foreground"> × {r.q}</span> : null}</span><span className="shrink-0 font-bold tabular-nums">{r0(r.value)} <span className="text-xs font-normal text-muted-foreground">{total ? Math.round((r.value / total) * 100) : 0}%</span></span></div>
          <span className="mt-1 block h-2 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full" style={{ width: `${total ? Math.max(2, (r.value / total) * 100) : 0}%`, background: tone }} /></span>
        </li>
      ))}
    </ul>
  );
}
export function BizReports() {
  const d = useMoney();
  const [period, setPeriod] = useState("monthly");
  const [cursor, setCursor] = useState(new Date());
  const v = useMemo(() => {
    if (!d) return null;
    const [a, b] = monthRange(cursor);
    const bills = d.bills.filter((x) => isRevenue(x) && inRange(x.date, a, b));
    const exps = d.expenses.filter((e) => inRange(e.date, a, b));
    const sum = summarize(bills, exps, d.pmap);
    let series;
    if (period === "weekly") {
      series = Array.from({ length: 8 }, (_, i) => {
        const end = new Date(); end.setDate(end.getDate() - (7 - i) * 7);
        const [wa, wb] = weekRange(end);
        const s = summarize(d.bills.filter((x) => isRevenue(x) && inRange(x.date, wa, wb)), d.expenses.filter((e) => inRange(e.date, wa, wb)), d.pmap);
        return { label: new Date(wa + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), revenue: Math.round(s.revenue), expense: Math.round(s.expenses), profit: Math.round(s.profit) };
      });
    } else series = monthsSeries(d, cursor);
    const svc = {}, pay = {}, per = {};
    for (const bl of bills) {
      for (const it of bl.items || []) { const k = it.product_name || "Other"; svc[k] = svc[k] || { name: k, value: 0, q: 0 }; svc[k].value += (Number(it.quantity) || 0) * (Number(it.unit_price) || 0); svc[k].q += Number(it.quantity) || 0; }
      const mk = { upi: "UPI", cash: "Cash", card: "Card", bank_transfer: "Bank transfer", cheque: "Cheque" }[bl.payment_method] || "Other"; pay[mk] = (pay[mk] || 0) + Number(bl.total_amount);
      if (bl.customer_id) per[bl.customer_id] = per[bl.customer_id] || { name: bl.customer_name, n: 0, value: 0 }, per[bl.customer_id].n++, per[bl.customer_id].value += Number(bl.total_amount);
    }
    const ec = {}; for (const e of exps) { const k = CAT_LABEL[e.category] || "Other"; ec[k] = (ec[k] || 0) + Number(e.amount); }
    const svcRows = Object.values(svc).sort((x, y) => y.value - x.value);
    return {
      bills, sum, series,
      services: svcRows.slice(0, 8), svcTotal: svcRows.reduce((t, x) => t + x.value, 0),
      pay: Object.entries(pay).map(([name, value]) => ({ name, value })).sort((x, y) => y.value - x.value),
      top: Object.values(per).sort((x, y) => y.value - x.value).slice(0, 6), repeat: Object.values(per).filter((x) => x.n > 1).length, people: Object.keys(per).length,
      exp: Object.entries(ec).map(([name, value]) => ({ name, value })).sort((x, y) => y.value - x.value),
    };
  }, [d, cursor, period]);
  const exportCsv = () => {
    if (!v) return;
    const rows = [["Bill", "Date", "Customer", "Phone", "Status", "Paid by", "Total", "Govt+agent", "Printing", "Postal", "Service fees", "Profit"]];
    for (const b of v.bills) { const c = billCosts(b, d.pmap); rows.push([b.invoice_number, b.date, b.customer_name || "", b.customer_phone || "", b.status, b.payment_method || "", b.total_amount, c.govt, c.printing, c.postal, c.productFees, Number(b.total_amount) - c.total]); }
    const csv = rows.map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })); a.download = `docufast-bills-${ymd(cursor).slice(0, 7)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  const s = v?.sum;
  return (
    <AdminLayout title="Reports" subtitle="How the counter is doing: revenue, expenses, services, payments and customers." wide
      action={(
        <div className="no-print flex flex-wrap gap-2">
          <Tabs value={period} onChange={setPeriod} items={[["weekly", "Weekly"], ["monthly", "Monthly"]]} />
          <button type="button" onClick={exportCsv} disabled={!v?.bills.length} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy disabled:opacity-50"><Download className="h-4 w-4" /> Excel (CSV)</button>
          <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#F5A623] px-4 text-sm font-bold text-navy"><Printer className="h-4 w-4" /> Print or PDF</button>
        </div>
      )}>
      <style>{PRINT_CSS}</style>
      <div className="mb-4"><MonthNav cursor={cursor} setCursor={setCursor} /></div>
      <StatGrid className="mb-4">
        <Stat label="Revenue" value={s ? r0(s.revenue) : "…"} icon={TrendingUp} tone="green" />
        <Stat label="Expenses" value={s ? r0(s.expenses) : "…"} icon={TrendingDown} tone="red" />
        <Stat label="Net profit" value={s ? r0(s.profit) : "…"} icon={Wallet} tone={s && s.profit < 0 ? "red" : "gold"} hint={s ? `${s.margin}% margin` : ""} />
        <Stat label="Bills" value={s ? s.count : "…"} icon={FileText} tone="sky" hint={s && s.count ? `${r0(s.revenue / s.count)} average` : ""} />
      </StatGrid>
      <Card title={period === "weekly" ? "Last 8 weeks" : "Six months to " + monthLabel(cursor)} className="mb-4">
        {v ? <MoneyChart data={v.series} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Revenue by service">{v ? <Bars rows={v.services} total={v.svcTotal} /> : "…"}</Card>
        <Card title="Payment methods">{v ? <Bars rows={v.pay} total={s.revenue} tone={GREEN} /> : "…"}</Card>
        <Card title="Top customers" subtitle={v ? `${v.people} customers this month · ${v.repeat} came more than once` : ""}>
          {!v ? "…" : v.top.length === 0 ? <p className="text-sm text-muted-foreground">Nothing this month.</p> : (
            <ul className="space-y-2 text-sm">{v.top.map((t) => <li key={t.name} className="flex justify-between gap-2"><span className="min-w-0 truncate font-semibold text-navy">{t.name} <span className="text-xs font-normal text-muted-foreground">{t.n} bill{t.n === 1 ? "" : "s"}</span></span><span className="font-bold tabular-nums">{r0(t.value)}</span></li>)}</ul>
          )}
        </Card>
        <Card title="Expenses by group">{v ? <Bars rows={v.exp} total={s.expenses} tone={RED} /> : "…"}</Card>
      </div>
    </AdminLayout>
  );
}
