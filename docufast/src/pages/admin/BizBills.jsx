import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Tabs, SearchBox, Toolbar, StatGrid, Stat, Empty } from "@/components/admin/ui";
import { FileText, Plus, Trash2, Printer, MessageCircle, ArrowLeft, Receipt, Pencil } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { rupee, rupee2, fmtDate, todayISO, phone10, billTotals, getBusiness, COLS } from "@/lib/biz";
import InvoiceDoc from "@/components/biz/InvoiceDoc";

const STATUS_TONE = { paid: "green", draft: "slate", sent: "sky", overdue: "red", cancelled: "slate" };
const STATUS_LABEL = { paid: "Paid", draft: "Draft", sent: "Sent", overdue: "Overdue", cancelled: "Cancelled" };

/* ---------------------------- list ---------------------------- */
export default function BizBills() {
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("invoice");
  const [q, setQ] = useState("");
  const [st, setSt] = useState("all");
  const navigate = useNavigate();
  const { can } = useStaffAccess();
  useEffect(() => {
    supabase.from("biz_invoices").select(COLS.invoices).order("date", { ascending: false }).order("invoice_number", { ascending: false }).limit(2000)
      .then(({ data }) => setRows(data || []));
  }, []);
  const list = useMemo(() => (rows || []).filter((r) => r.document_type === tab).filter((r) => st === "all" || (st === "unpaid" ? !["paid", "cancelled"].includes(r.status) : r.status === st)).filter((r) => {
    const s = q.trim().toLowerCase();
    return !s || [r.invoice_number, r.customer_name, r.customer_phone].some((x) => String(x || "").toLowerCase().includes(s));
  }), [rows, tab, q, st]);
  const month = todayISO().slice(0, 7);
  const bills = (rows || []).filter((r) => r.document_type === "invoice" && r.status !== "cancelled");
  const thisMonth = bills.filter((r) => String(r.date).startsWith(month));
  const due = bills.filter((r) => r.status !== "paid").reduce((s, r) => s + Number(r.total_amount) - Number(r.advance_payment || 0), 0);

  return (
    <AdminLayout title="Bills and quotations" subtitle="Counter bills for walk-in and phone customers. Same numbering as the old CRM (DF-…)." wide
      action={can("crm", "act") && <Link to="/admin-bills/new" className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> New bill</Link>}>
      <StatGrid className="mb-4">
        <Stat label="Bills this month" value={rows ? thisMonth.length : "…"} icon={FileText} />
        <Stat label="Billed this month" value={rows ? rupee(thisMonth.reduce((s, r) => s + Number(r.total_amount), 0)) : "…"} tone="green" icon={Receipt} />
        <Stat label="All bills" value={rows ? bills.length : "…"} tone="sky" />
        <Stat label="Still to collect" value={rows ? rupee(due) : "…"} tone={due > 0 ? "red" : "slate"} />
      </StatGrid>
      <Toolbar>
        <Tabs value={tab} onChange={setTab} items={[["invoice", "Bills", rows?.filter((r) => r.document_type === "invoice").length], ["quotation", "Quotations", rows?.filter((r) => r.document_type === "quotation").length]]} />
        {tab === "invoice" && <select aria-label="Filter by status" value={st} onChange={(e) => setSt(e.target.value)} className="h-10 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-navy"><option value="all">All statuses</option><option value="paid">Paid</option><option value="unpaid">Not paid yet</option><option value="cancelled">Cancelled</option></select>}
        <SearchBox value={q} onChange={setQ} placeholder="Bill number, name or phone" />
      </Toolbar>
      <Card flush className="mt-3">
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : list.length === 0 ? (
          <Empty icon={FileText} title={tab === "invoice" ? "No bills found" : "No quotations yet"} text="Make one with New bill." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Number</th><th className="px-2 py-2">Customer</th><th className="px-2 py-2">Date</th><th className="px-2 py-2 text-right">Amount</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Paid by</th></tr></thead>
              <tbody>
                {list.slice(0, 300).map((r) => (
                  <tr key={r.id} onClick={() => navigate(`/admin-bills/${r.id}`)} className="cursor-pointer border-t border-border hover:bg-secondary/50">
                    <td className="px-4 py-2.5"><Link to={`/admin-bills/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-blue-700 hover:underline">{r.invoice_number}</Link></td>
                    <td className="px-2 py-2.5"><span className="font-semibold text-navy">{r.customer_name || "Walk-in"}</span>{r.customer_phone && <span className="block text-xs text-muted-foreground">{r.customer_phone}</span>}</td>
                    <td className="px-2 py-2.5 whitespace-nowrap text-muted-foreground">{fmtDate(r.date)}</td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums">{rupee(r.total_amount)}</td>
                    <td className="px-2 py-2.5"><Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status] || r.status}</Badge></td>
                    <td className="px-2 py-2.5 text-muted-foreground">{String(r.payment_method || "—").replace("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length > 300 && <p className="p-3 text-center text-xs text-muted-foreground">Showing the newest 300. Search to find older ones.</p>}
          </div>
        )}
      </Card>
    </AdminLayout>
  );
}

/* ---------------------------- view ---------------------------- */
export function BizBillView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useStaffAccess();
  const [bill, setBill] = useState(null);
  const [biz, setBiz] = useState(null);
  useEffect(() => {
    supabase.from("biz_invoices").select("*").eq("id", id).maybeSingle().then(({ data }) => setBill(data || false));
    getBusiness().then(setBiz);
  }, [id]);
  if (bill === false) return <AdminLayout title="Bill not found"><Card><Empty icon={FileText} title="This bill doesn't exist" /></Card></AdminLayout>;
  if (!bill || !biz) return <AdminLayout title="Loading…"><Card><p className="text-sm text-muted-foreground">Loading…</p></Card></AdminLayout>;

  const markPaid = async (method) => {
    const { data, error } = await supabase.from("biz_invoices").update({ status: "paid", payment_method: method }).eq("id", id).select().single();
    if (error) return dfAlert(error.message);
    setBill(data);
  };
  const convert = async () => {
    const { data: num, error: e1 } = await supabase.rpc("next_bill_number", { doc: "invoice" });
    if (e1) return dfAlert(e1.message);
    const { id: _i, legacy_id: _l, created_date: _c, updated_date: _u, ...rest } = bill;
    const { data, error } = await supabase.from("biz_invoices").insert({ ...rest, document_type: "invoice", invoice_number: num, status: "draft", date: todayISO() }).select().single();
    if (error) return dfAlert(error.message);
    navigate(`/admin-bills/${data.id}`);
  };
  const cancel = async () => {
    if (!(await dfConfirm(`Cancel ${bill.invoice_number}? It stays in the records as cancelled, and its number is never reused.`))) return;
    const { data, error } = await supabase.from("biz_invoices").update({ status: "cancelled" }).eq("id", id).select().single();
    if (error) return dfAlert(error.message);
    setBill(data);
  };
  const wa = () => {
    const due = bill.status === "paid" ? 0 : Number(bill.total_amount) - Number(bill.advance_payment || 0);
    const txt = `${biz.name}\n${bill.document_type === "quotation" ? "Quotation" : "Bill"} ${bill.invoice_number} · ${fmtDate(bill.date)}\n` +
      (bill.items || []).map((it) => `• ${it.product_name} × ${it.quantity}: ${rupee2(it.quantity * it.unit_price)}`).join("\n") +
      `\nTotal: ${rupee2(bill.total_amount)}${due > 0 ? `\nBalance due: ${rupee2(due)}${biz.upi_id ? `\nPay by UPI: ${biz.upi_id}` : ""}` : "\nPaid. Thank you!"}`;
    const ph = phone10(bill.customer_phone);
    window.open(`https://wa.me/${ph ? "91" + ph : ""}?text=${encodeURIComponent(txt)}`, "_blank", "noopener");
  };

  return (
    <AdminLayout title={`${bill.document_type === "quotation" ? "Quotation" : "Bill"} ${bill.invoice_number}`} subtitle={`${bill.customer_name || "Walk-in"} · ${fmtDate(bill.date)}`} wide
      action={<Link to="/admin-bills" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy print:hidden"><ArrowLeft className="h-4 w-4" /> All bills</Link>}>
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Printer className="h-4 w-4" /> Print or save PDF</button>
        <button type="button" onClick={wa} className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"><MessageCircle className="h-4 w-4" /> Send on WhatsApp</button>
        {can("crm", "act") && bill.document_type === "invoice" && bill.status !== "paid" && bill.status !== "cancelled" && ["cash", "upi"].map((m) => (
          <button key={m} type="button" onClick={() => markPaid(m)} className="h-11 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800">Paid by {m.toUpperCase()}</button>
        ))}
        {can("crm", "act") && bill.status !== "cancelled" && <Link to={`/admin-bills/${bill.id}/edit`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy"><Pencil className="h-4 w-4" /> Edit</Link>}
        {can("crm", "act") && bill.document_type === "quotation" && <button type="button" onClick={convert} className="h-11 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy">Turn into a bill</button>}
        {can("crm", "act") && bill.status !== "cancelled" && <button type="button" onClick={cancel} className="h-11 rounded-xl border border-red-200 bg-white px-4 text-sm font-bold text-red-700">Cancel</button>}
      </div>
      {bill.status === "cancelled" && <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700 print:hidden">This bill is cancelled.</p>}
      <div className="print-area"><InvoiceDoc bill={bill} biz={biz} /></div>
      <style>{`@media print { body * { visibility: hidden; } .print-area, .print-area * { visibility: visible; } .print-area { position: absolute; left: 0; top: 0; width: 210mm; } .print-area .invoice-doc { width: 210mm; min-height: 297mm; box-shadow: none; } @page { size: A4; margin: 0; } html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
    </AdminLayout>
  );
}

/* ---------------------------- new bill ---------------------------- */
export function BizBillNew() {
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const [params] = useSearchParams();
  const [orig, setOrig] = useState(null);
  const [biz, setBiz] = useState({});
  const [date, setDate] = useState(todayISO());
  const [doc, setDoc] = useState(params.get("type") === "quotation" ? "quotation" : "invoice");
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cust, setCust] = useState({ id: null, name: "", phone: "", address: "", gst: "" });
  const [items, setItems] = useState([]);
  const [extra, setExtra] = useState({ discount: 0, advance_payment: 0, govt_fees: 0, printing_charges: 0, postal_charges: 0 });
  const [pay, setPay] = useState("upi");
  const [delivery, setDelivery] = useState("self_pickup");
  const [notes, setNotes] = useState("");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("biz_products").select("id,name,price,gst_rate,hsn_code,application_fees,unit,status,review_note").eq("status", "active").order("name").then(({ data }) => setProducts(data || []));
    supabase.from("biz_customers").select("id,name,phone,address,gst_number").order("name").limit(5000).then(({ data }) => {
      setCustomers(data || []);
      const pre = params.get("customer");
      const c = pre && (data || []).find((x) => x.id === pre);
      if (c && !editId) setCust({ id: c.id, name: c.name, phone: c.phone || "", address: c.address || "", gst: c.gst_number || "" });
    });
    getBusiness().then(setBiz);
    if (editId) supabase.from("biz_invoices").select("*").eq("id", editId).maybeSingle().then(({ data: b }) => {
      if (!b) return;
      setOrig(b); setDoc(b.document_type); setDate(b.date || todayISO());
      setCust({ id: b.customer_id, name: b.customer_name || "", phone: b.customer_phone || "", address: b.customer_address || "", gst: b.customer_gst || "" });
      setItems((b.items || []).map((it) => ({ product_id: it.product_id || null, product_name: it.product_name, quantity: it.quantity, unit_price: it.unit_price, gst_rate: Number(it.gst_rate || 0), hsn_code: it.hsn_code || "", size_type: it.size_type || "" })));
      setExtra({ discount: b.discount || 0, advance_payment: b.advance_payment || 0, govt_fees: b.govt_fees || 0, printing_charges: b.printing_charges || 0, postal_charges: b.postal_charges || 0 });
      setPay(b.status === "paid" ? b.payment_method || "upi" : "unpaid"); setDelivery(b.delivery_through || "self_pickup"); setNotes(b.notes || "");
    });
  }, [editId]);
  const t = billTotals(items, extra);
  const svcFees = items.reduce((sum, it) => { const p = products.find((x) => x.id === it.product_id); return sum + (p?.application_fees || []).reduce((a2, f) => a2 + Number(f.amount || 0), 0) * (Number(it.quantity) || 0); }, 0);
  const matches = cust.phone.length >= 4 && !cust.id ? customers.filter((c) => (c.phone || "").includes(phone10(cust.phone)) || c.name.toLowerCase().includes(cust.phone.toLowerCase())).slice(0, 5) : [];

  const addItem = (p) => {
    setItems((xs) => [...xs, { product_id: p.id, product_name: p.name, quantity: 1, unit_price: Number(p.price), gst_rate: biz.gstin ? Number(p.gst_rate || 0) : 0, hsn_code: p.hsn_code || "", size_type: "" }]);
    setPick("");
  };
  const upd = (i, k, v) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async () => {
    if (!items.length) return dfAlert("Add at least one service.");
    if (!cust.name.trim() && !cust.phone.trim()) return dfAlert("Add the customer's name or phone.");
    setBusy(true);
    try {
      let customerId = cust.id;
      if (!customerId) {
        const { data, error } = await supabase.from("biz_customers").insert({ name: cust.name.trim() || "Walk-in customer", phone: phone10(cust.phone) || null, address: cust.address || null, gst_number: cust.gst || null }).select("id").single();
        if (error) throw error;
        customerId = data.id;
      }
      let num = orig?.invoice_number;
      if (!orig) { const r1 = await supabase.rpc("next_bill_number", { doc }); if (r1.error) throw r1.error; num = r1.data; }
      const adv = Number(extra.advance_payment || 0);
      const paidNow = doc === "invoice" && pay !== "unpaid" && (adv === 0 || adv >= t.total_amount);
      const row = {
        document_type: doc, invoice_number: num, customer_id: customerId, customer_name: cust.name.trim() || "Walk-in customer", customer_phone: phone10(cust.phone) || null,
        customer_address: cust.address || null, customer_gst: cust.gst || null, date: date || todayISO(),
        items: items.map((it) => ({ ...it, quantity: Number(it.quantity) || 0, unit_price: Number(it.unit_price) || 0, gst_amount: (Number(it.quantity) * Number(it.unit_price) * Number(it.gst_rate || 0)) / 100, total: Number(it.quantity) * Number(it.unit_price) })),
        subtotal: t.subtotal, total_gst: t.total_gst, govt_fees: Number(extra.govt_fees) || 0, printing_charges: Number(extra.printing_charges) || 0, postal_charges: Number(extra.postal_charges) || 0,
        discount: Number(extra.discount) || 0, total_amount: t.total_amount, advance_payment: Number(extra.advance_payment) || 0, delivery_through: delivery,
        quotation_validity: doc === "quotation" ? 30 : null, status: doc === "quotation" ? "sent" : paidNow ? "paid" : adv > 0 ? "sent" : "draft", payment_method: doc === "invoice" && pay !== "unpaid" ? pay : null, notes: notes || null,
      };
      if (orig) {
        if (orig.document_type === "quotation") row.status = orig.status;
        const { error } = await supabase.from("biz_invoices").update(row).eq("id", orig.id);
        if (error) throw error;
        navigate(`/admin-bills/${orig.id}`, { replace: true });
        return;
      }
      const { data, error } = await supabase.from("biz_invoices").insert(row).select("id").single();
      if (error) throw error;
      navigate(`/admin-bills/${data.id}`, { replace: true });
    } catch (e) { dfAlert(e.message || String(e)); } finally { setBusy(false); }
  };

  const inp = "h-11 rounded-xl border border-border bg-white px-3 text-base font-medium";
  const plist = products.filter((p) => !pick || p.name.toLowerCase().includes(pick.toLowerCase())).slice(0, 8);
  return (
    <AdminLayout title={orig ? `Edit ${orig.invoice_number}` : doc === "quotation" ? "New quotation" : "New bill"} subtitle="Pick services from your list. The customer pays the service prices; your costs go in the yellow box for profit." wide
      action={orig && <Link to={`/admin-bills/${orig.id}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy"><ArrowLeft className="h-4 w-4" /> Back to bill</Link>}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          {!orig && <Tabs value={doc} onChange={setDoc} items={[["invoice", "Bill"], ["quotation", "Quotation"]]} />}
          <Card title="Customer">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="relative flex flex-col gap-1 text-xs font-bold text-navy">Phone (search existing)
                <input className={inp} inputMode="tel" value={cust.phone} onChange={(e) => setCust({ ...cust, id: null, phone: e.target.value })} placeholder="98480 12345" />
                {matches.length > 0 && (
                  <ul className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border bg-white shadow-lg">
                    {matches.map((c) => <li key={c.id}><button type="button" onClick={() => setCust({ id: c.id, name: c.name, phone: c.phone || "", address: c.address || "", gst: c.gst_number || "" })} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-secondary"><span className="font-bold">{c.name}</span><span className="text-muted-foreground">{c.phone}</span></button></li>)}
                  </ul>
                )}
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-navy">Name<input className={inp} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-xs font-bold text-navy">Address (optional)<input className={inp} value={cust.address} onChange={(e) => setCust({ ...cust, address: e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-xs font-bold text-navy">GSTIN (business customers)<input className={inp} value={cust.gst} onChange={(e) => setCust({ ...cust, gst: e.target.value.toUpperCase() })} /></label>
            </div>
            {cust.id && <p className="mt-2 text-xs font-semibold text-emerald-700">Existing customer · <button type="button" className="underline" onClick={() => setCust({ id: null, name: "", phone: "", address: "", gst: "" })}>change</button></p>}
          </Card>
          <Card title="Services">
            <div className="relative mb-3">
              <input className={inp + " w-full"} value={pick} onChange={(e) => setPick(e.target.value)} placeholder="Type to add a service: PAN, xerox, photos…" aria-label="Add a service" />
              {pick && (
                <ul className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border bg-white shadow-lg">
                  {plist.map((p) => <li key={p.id}><button type="button" onClick={() => addItem(p)} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-secondary"><span className="font-bold">{p.name}</span><span className="text-muted-foreground">{rupee(p.price)}</span></button></li>)}
                  {plist.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No service matches. Add it in Counter services.</li>}
                </ul>
              )}
            </div>
            {items.length === 0 ? <p className="text-sm text-muted-foreground">No services yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="py-1.5">Service</th><th className="px-1 py-1.5 text-right">Qty</th><th className="px-1 py-1.5 text-right">Rate</th><th className="py-1.5 text-right">Amount</th><th /></tr></thead>
                  <tbody>
                    {items.map((it, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className="py-2 pr-2"><span className="font-semibold text-navy">{it.product_name}</span><input aria-label="Details" value={it.size_type} onChange={(e) => upd(i, "size_type", e.target.value)} placeholder="Details (optional)" className="mt-1 block h-8 w-full rounded-lg border border-border px-2 text-xs" /></td>
                        <td className="px-1 py-2 text-right"><input aria-label="Quantity" inputMode="numeric" value={it.quantity} onChange={(e) => upd(i, "quantity", e.target.value)} className="h-9 w-16 rounded-lg border border-border px-2 text-right" /></td>
                        <td className="px-1 py-2 text-right"><input aria-label="Rate" inputMode="decimal" value={it.unit_price} onChange={(e) => upd(i, "unit_price", e.target.value)} className="h-9 w-20 rounded-lg border border-border px-2 text-right" /></td>
                        <td className="py-2 text-right font-bold tabular-nums">{rupee2((Number(it.quantity) || 0) * (Number(it.unit_price) || 0))}</td>
                        <td className="py-2 pl-2"><button type="button" aria-label="Remove" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="flex h-9 w-9 items-center justify-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Payment">
            <div className="grid gap-3 sm:grid-cols-2">
              {[["discount", "Discount (₹)"], ["advance_payment", "Advance paid (₹)"]].map(([k, l]) => (
                <label key={k} className="flex flex-col gap-1 text-xs font-bold text-navy">{l}<input className={inp} inputMode="decimal" value={extra[k]} onChange={(e) => setExtra({ ...extra, [k]: e.target.value })} /></label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {doc === "invoice" && [["upi", "UPI"], ["cash", "Cash"], ["card", "Card"], ["bank_transfer", "Bank transfer"], ["unpaid", "Not paid yet"]].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={pay === k} onClick={() => setPay(k)} className={`h-10 rounded-lg px-3 text-sm font-bold ${pay === k ? "border-2 border-navy bg-[#FFF6DE] text-navy" : "border border-border bg-white text-navy"}`}>{l}</button>
              ))}
              <select aria-label="Delivery" value={delivery} onChange={(e) => setDelivery(e.target.value)} className="h-10 rounded-lg border border-border bg-white px-2 text-sm font-semibold"><option value="self_pickup">Self pickup</option><option value="courier">Courier</option><option value="doorstep_delivery">Doorstep delivery</option></select>
            </div>
            <label className="mt-3 flex max-w-xs flex-col gap-1 text-xs font-bold text-navy">Bill date<input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="mt-3 flex flex-col gap-1 text-xs font-bold text-navy">Note on the bill (optional)<input className={inp} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </Card>
          {doc === "invoice" && (
            <section className="rounded-2xl border border-dashed border-amber-400 bg-amber-50/60 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">Our costs on this bill <span className="font-semibold normal-case tracking-normal text-amber-700">· not printed, not added to the total · taken off for profit</span></p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {[["govt_fees", "Govt + agent fees (₹)"], ["printing_charges", "Printing (₹)"], ["postal_charges", "Postal (₹)"]].map(([k, l]) => (
                  <label key={k} className="flex flex-col gap-1 text-xs font-bold text-navy">{l}<input className={inp} inputMode="decimal" value={extra[k]} onChange={(e) => setExtra({ ...extra, [k]: e.target.value })} /></label>
                ))}
              </div>
            </section>
          )}
        </div>
        <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <Card title="Total">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt>Services</dt><dd className="tabular-nums">{rupee2(t.subtotal)}</dd></div>
              {t.total_gst > 0 && <div className="flex justify-between"><dt>GST</dt><dd className="tabular-nums">{rupee2(t.total_gst)}</dd></div>}
              {Number(extra.discount) > 0 && <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">−{rupee2(extra.discount)}</dd></div>}
              {t.round_off !== 0 && <div className="flex justify-between text-muted-foreground"><dt>Round off</dt><dd className="tabular-nums">{rupee2(t.round_off)}</dd></div>}
              <div className="flex justify-between border-t-2 border-navy pt-2 text-lg font-extrabold text-navy"><dt>Total</dt><dd className="tabular-nums">{rupee2(t.total_amount)}</dd></div>
              {Number(extra.advance_payment) > 0 && <div className="flex justify-between font-bold"><dt>Balance due</dt><dd className="tabular-nums">{rupee2(Math.max(0, t.total_amount - Number(extra.advance_payment)))}</dd></div>}
              {doc === "invoice" && t.costs + svcFees > 0 && <div className="flex justify-between border-t border-dashed border-amber-300 pt-2 text-emerald-700"><dt>Your profit on this bill</dt><dd className="font-bold tabular-nums">{rupee2(t.total_amount - t.costs - svcFees)}</dd></div>}
            </dl>
            {orig && Math.abs(Number(orig.total_amount) - t.total_amount) > 0.5 && <p className="mt-3 rounded-lg bg-[#FFF6DE] p-2 text-xs font-bold text-[#7A5200]">Total changes from {rupee2(orig.total_amount)} to {rupee2(t.total_amount)}.</p>}
            <button type="button" disabled={busy} onClick={save} className="mt-4 h-12 w-full rounded-xl bg-navy text-base font-bold text-white disabled:opacity-60">{busy ? "Saving…" : orig ? "Save changes" : doc === "quotation" ? "Save quotation" : "Save bill"}</button>
            <p className="mt-2 text-center text-xs text-muted-foreground">{orig ? `Keeps its number, ${orig.invoice_number}.` : "Gets the next number (DF-…) when saved."} Then print, save as PDF or send on WhatsApp.</p>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
