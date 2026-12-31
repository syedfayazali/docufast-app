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
import { CustomerPicker, ServicePicker, CustomerFields, EMPTY_CUSTOMER } from "@/components/biz/Pickers";
import { GROUPS } from "@/pages/admin/BizServices";

const STATUS_TONE = { paid: "green", draft: "slate", sent: "sky", overdue: "red", cancelled: "slate" };
const STATUS_LABEL = { paid: "Paid", draft: "Draft", sent: "Sent", overdue: "Overdue", cancelled: "Cancelled" };

/* ---------------------------- list ---------------------------- */
export default function BizBills() {
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [remind, setRemind] = useState(false);
  const [reminded, setReminded] = useState([]);
  const navigate = useNavigate();
  const { can } = useStaffAccess();
  useEffect(() => {
    supabase.from("biz_invoices").select(COLS.invoices).order("date", { ascending: false }).order("invoice_number", { ascending: false }).limit(2000)
      .then(({ data }) => setRows(data || []));
  }, []);
  const today = todayISO();
  // Overdue = an issued bill not yet paid whose due date has passed (or marked overdue).
  const isOverdue = (r) => r.document_type === "invoice" && !["paid", "cancelled", "draft"].includes(r.status) && (r.status === "overdue" || (r.due_date && r.due_date < today));
  const statusOf = (r) => (isOverdue(r) ? "overdue" : r.status);
  const TABS = { all: () => true, invoice: (r) => r.document_type === "invoice", quotation: (r) => r.document_type === "quotation", draft: (r) => r.document_type === "invoice" && r.status === "draft", sent: (r) => r.document_type === "invoice" && r.status === "sent" && !isOverdue(r), paid: (r) => r.document_type === "invoice" && r.status === "paid", overdue: isOverdue, cancelled: (r) => r.status === "cancelled" };
  const list = useMemo(() => (rows || []).filter(TABS[tab]).filter((r) => {
    const s = q.trim().toLowerCase();
    return !s || [r.invoice_number, r.customer_name, r.customer_phone, r.customer_company].some((x) => String(x || "").toLowerCase().includes(s));
  }), [rows, tab, q]);
  const unpaid = (rows || []).filter((r) => r.document_type === "invoice" && !["paid", "cancelled"].includes(r.status) && Number(r.total_amount) - Number(r.advance_payment || 0) > 0);
  const remindText = (r) => { const bal = Number(r.total_amount) - Number(r.advance_payment || 0); return `Hello ${r.customer_name || ""}, this is a friendly reminder from DocuFast India. Bill ${r.invoice_number} dated ${fmtDate(r.date)} has a balance of ${rupee2(bal)}${r.due_date ? `, due on ${fmtDate(r.due_date)}` : ""}. You can pay by UPI or at our counter. Thank you!`; };
  const month = todayISO().slice(0, 7);
  const bills = (rows || []).filter((r) => r.document_type === "invoice" && r.status !== "cancelled");
  const thisMonth = bills.filter((r) => String(r.date).startsWith(month));
  const due = bills.filter((r) => r.status !== "paid").reduce((s, r) => s + Number(r.total_amount) - Number(r.advance_payment || 0), 0);

  return (
    <AdminLayout title="Bills and quotations" subtitle="Counter bills for walk-in and phone customers. Same numbering as the old CRM (DF-…)." wide
      action={can("crm", "act") && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRemind(!remind)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-emerald-800"><MessageCircle className="h-4 w-4" /> Send reminders{unpaid.length ? ` (${unpaid.length})` : ""}</button>
          <Link to="/admin-bills/new?type=quotation" className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy"><FileText className="h-4 w-4" /> New quotation</Link>
          <Link to="/admin-bills/new" className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> New bill</Link>
        </div>
      )}>
      <StatGrid className="mb-4">
        <Stat label="Bills this month" value={rows ? thisMonth.length : "…"} icon={FileText} />
        <Stat label="Billed this month" value={rows ? rupee(thisMonth.reduce((s, r) => s + Number(r.total_amount), 0)) : "…"} tone="green" icon={Receipt} />
        <Stat label="All bills" value={rows ? bills.length : "…"} tone="sky" />
        <Stat label="Still to collect" value={rows ? rupee(due) : "…"} tone={due > 0 ? "red" : "slate"} />
      </StatGrid>
      <Toolbar>
        <Tabs value={tab} onChange={setTab} items={[["all", "All", rows?.length], ["invoice", "Bills"], ["quotation", "Quotations", rows?.filter(TABS.quotation).length], ["draft", "Draft", rows?.filter(TABS.draft).length], ["sent", "Sent", rows?.filter(TABS.sent).length], ["paid", "Paid"], ["overdue", "Overdue", rows?.filter(isOverdue).length], ["cancelled", "Cancelled"]]} />
        <SearchBox value={q} onChange={setQ} placeholder="Bill number, name, company or phone" />
      </Toolbar>
      {remind && (
        <Card title={`Payment reminders · ${unpaid.length} bill${unpaid.length === 1 ? "" : "s"} with money still owed`} subtitle="Tap Send: WhatsApp opens with a polite reminder ready to send." className="mt-3"
          action={<button type="button" onClick={() => setRemind(false)} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">Close</button>}>
          {unpaid.length === 0 ? <p className="text-sm text-muted-foreground">Nobody owes you money. 🎉</p> : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {unpaid.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="w-20 font-bold text-blue-700">{r.invoice_number}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-navy">{r.customer_company || r.customer_name}{isOverdue(r) && <span className="ml-2 rounded bg-red-50 px-1.5 text-[11px] font-bold text-red-700">Overdue</span>}</span>
                  <span className="font-bold tabular-nums">{rupee(Number(r.total_amount) - Number(r.advance_payment || 0))}</span>
                  {r.customer_phone ? (
                    <a href={`https://wa.me/91${phone10(r.customer_phone)}?text=${encodeURIComponent(remindText(r))}`} target="_blank" rel="noopener" onClick={() => setReminded((x) => [...x, r.id])}
                      className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-bold ${reminded.includes(r.id) ? "border border-border text-muted-foreground" : "bg-emerald-700 text-white"}`}><MessageCircle className="h-3.5 w-3.5" />{reminded.includes(r.id) ? "Sent" : "Send"}</a>
                  ) : <span className="text-xs text-muted-foreground">No phone</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <Card flush className="mt-3">
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : list.length === 0 ? (
          <Empty icon={FileText} title="Nothing here" text={q ? "Try a different search." : "Make one with New bill."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Number</th><th className="px-2 py-2">Customer</th><th className="px-2 py-2">Date</th><th className="px-2 py-2 text-right">Amount</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Paid by</th></tr></thead>
              <tbody>
                {list.slice(0, 300).map((r) => (
                  <tr key={r.id} onClick={() => navigate(`/admin-bills/${r.id}`)} className="cursor-pointer border-t border-border hover:bg-secondary/50">
                    <td className="px-4 py-2.5"><Link to={`/admin-bills/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-blue-700 hover:underline">{r.invoice_number}</Link></td>
                    <td className="px-2 py-2.5"><span className="font-semibold text-navy">{r.customer_company || r.customer_name || "Walk-in"}</span>{r.customer_type === "business" && <span className="ml-1.5 rounded bg-[#FFF4DC] px-1 text-[10px] font-extrabold text-[#9A5B00]">B2B</span>}{r.customer_phone && <span className="block text-xs text-muted-foreground">{r.customer_phone}</span>}</td>
                    <td className="px-2 py-2.5 whitespace-nowrap text-muted-foreground">{fmtDate(r.date)}</td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums">{rupee(r.total_amount)}</td>
                    <td className="px-2 py-2.5"><Badge tone={STATUS_TONE[statusOf(r)]}>{r.document_type === "quotation" ? "Quotation" : STATUS_LABEL[statusOf(r)] || r.status}</Badge></td>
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
      <style>{`@media print { body * { visibility: hidden; } .print-area, .print-area * { visibility: visible; } .print-area { position: absolute; left: 6mm; top: 5mm; width: 210mm; zoom: 0.94; } .print-area .invoice-doc { width: 210mm; min-height: 297mm; height: 297mm; overflow: hidden; box-shadow: none; break-inside: avoid; page-break-after: avoid; } html, body { height: 297mm; overflow: hidden; } @page { size: A4; margin: 0; } html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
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
  const [po, setPo] = useState("");
  const [terms, setTerms] = useState("Due on receipt");
  const [dueDate, setDueDate] = useState("");
  const [doc, setDoc] = useState(params.get("type") === "quotation" ? "quotation" : "invoice");
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cust, setCust] = useState(null); // picked customer row, or a new one (no id)
  const [items, setItems] = useState([]);
  const [extra, setExtra] = useState({ discount: 0, advance_payment: 0, govt_fees: 0, agent_fees: 0, printing_charges: 0, postal_charges: 0 });
  const [pay, setPay] = useState("upi");
  const [delivery, setDelivery] = useState("self_pickup");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("biz_products").select("id,name,category,price,gst_rate,hsn_code,application_fees,unit,status,review_note").eq("status", "active").order("name").then(({ data }) => setProducts(data || []));
    supabase.from("biz_customers").select("id,name,phone,address,city,state,company,gst_number,customer_type,payment_terms").order("name").limit(5000).then(({ data }) => {
      setCustomers(data || []);
      const pre = params.get("customer");
      const c = pre && (data || []).find((x) => x.id === pre);
      if (c && !editId) setCust(c);
    });
    getBusiness().then(setBiz);
    if (editId) supabase.from("biz_invoices").select("*").eq("id", editId).maybeSingle().then(({ data: b }) => {
      if (!b) return;
      setOrig(b); setDoc(b.document_type); setDate(b.date || todayISO());
      setCust({ id: b.customer_id, name: b.customer_name || "", phone: b.customer_phone || "", address: b.customer_address || "", gst_number: b.customer_gst || "", customer_type: b.customer_type || "individual", company: b.customer_company || "" });
      setPo(b.po_number || ""); setTerms(b.payment_terms || "Due on receipt"); setDueDate(b.due_date || "");
      setItems((b.items || []).map((it) => ({ product_id: it.product_id || null, product_name: it.product_name, quantity: it.quantity, unit_price: it.unit_price, gst_rate: Number(it.gst_rate || 0), hsn_code: it.hsn_code || "", size_type: it.size_type || "", ...(it.govt_fee != null ? { govt_fee: Number(it.govt_fee) } : {}) })));
      setExtra({ discount: b.discount || 0, advance_payment: b.advance_payment || 0, govt_fees: b.govt_fees || 0, agent_fees: b.agent_fees || 0, printing_charges: b.printing_charges || 0, postal_charges: b.postal_charges || 0 });
      setPay(b.status === "paid" ? b.payment_method || "upi" : "unpaid"); setDelivery(b.delivery_through || "self_pickup"); setNotes(b.notes || "");
    });
  }, [editId]);
  const t = billTotals(items, extra);
  const isB2B = cust?.customer_type === "business";
  const termDays = (x) => Number((String(x).match(/(\d+)/) || [0, 0])[1]);
  useEffect(() => { // business bills: due date follows the payment terms
    if (!isB2B) return;
    const d = new Date((date || todayISO()) + "T00:00:00"); d.setDate(d.getDate() + termDays(terms));
    setDueDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  }, [isB2B, terms, date]);
  const svcFees = items.reduce((sum, it) => { const p = products.find((x) => x.id === it.product_id); const fee = it.govt_fee != null ? Number(it.govt_fee) || 0 : (p?.application_fees || []).reduce((a2, f) => a2 + Number(f.amount || 0), 0); return sum + fee * (Number(it.quantity) || 0); }, 0);

  const addItem = (p) => {
    const fee = (p.application_fees || []).reduce((a, f) => a + Number(f.amount || 0), 0);
    setItems((xs) => [...xs, { product_id: p.id, product_name: p.name, quantity: 1, unit_price: Number(p.price), gst_rate: biz.gstin ? Number(p.gst_rate || 0) : 0, hsn_code: p.hsn_code || "", size_type: "", govt_fee: fee }]);
  };
  const upd = (i, k, v) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async () => {
    if (!items.length) return dfAlert("Add at least one service.");
    if (!cust || (!String(cust.name || "").trim() && !String(cust.phone || "").trim())) return dfAlert("Choose a customer, or add a new one with a name or phone.");
    if (isB2B && !String(cust.company || "").trim()) return dfAlert("Add the business name for a business bill.");
    setBusy(true);
    try {
      let customerId = cust.id;
      if (!customerId) {
        const { data, error } = await supabase.from("biz_customers").insert({ name: cust.name.trim() || "Walk-in customer", phone: phone10(cust.phone) || null, address: cust.address || null, city: cust.city || null, state: cust.state || null, gst_number: cust.gst_number || null, customer_type: isB2B ? "business" : "individual", company: cust.company || null, payment_terms: isB2B ? terms : null }).select("id").single();
        if (error) throw error;
        customerId = data.id;
      }
      let num = orig?.invoice_number;
      if (!orig) { const r1 = await supabase.rpc("next_bill_number", { doc }); if (r1.error) throw r1.error; num = r1.data; }
      const adv = Number(extra.advance_payment || 0);
      const paidNow = doc === "invoice" && pay !== "unpaid" && (adv === 0 || adv >= t.total_amount);
      const row = {
        document_type: doc, invoice_number: num, customer_id: customerId, customer_name: String(cust.name || "").trim() || "Walk-in customer", customer_phone: phone10(cust.phone) || null,
        customer_address: [cust.address, cust.city].filter(Boolean).join(", ") || null, customer_gst: cust.gst_number || null, customer_type: isB2B ? "business" : "individual", customer_company: isB2B ? cust.company || null : null, po_number: isB2B ? po || null : null, payment_terms: isB2B ? terms : null, due_date: isB2B ? dueDate || null : orig?.due_date || null, date: date || todayISO(),
        items: items.map((it) => ({ ...it, quantity: Number(it.quantity) || 0, unit_price: Number(it.unit_price) || 0, gst_amount: (Number(it.quantity) * Number(it.unit_price) * Number(it.gst_rate || 0)) / 100, total: Number(it.quantity) * Number(it.unit_price) })),
        subtotal: t.subtotal, total_gst: t.total_gst, govt_fees: Number(extra.govt_fees) || 0, agent_fees: Number(extra.agent_fees) || 0, printing_charges: Number(extra.printing_charges) || 0, postal_charges: Number(extra.postal_charges) || 0,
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
  return (
    <AdminLayout title={orig ? `Edit ${orig.invoice_number}` : doc === "quotation" ? "New quotation" : "New bill"} subtitle="Pick services from your list. Prices already include government fees, printing and postal; the invoice shows them as included. The agent fee is never shown." wide
      action={orig && <Link to={`/admin-bills/${orig.id}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy"><ArrowLeft className="h-4 w-4" /> Back to bill</Link>}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          {!orig && <Tabs value={doc} onChange={setDoc} items={[["invoice", "Bill"], ["quotation", "Quotation"]]} />}
          <Card title="Customer">
            <CustomerPicker customers={customers} value={cust?.id ? cust : null}
              onPick={(c) => { setCust({ ...c, address: [c.address, c.city].filter(Boolean).join(", "), city: "" }); setTerms(c.payment_terms || "Due on receipt"); setPo(""); }}
              onNew={(q) => setCust({ ...EMPTY_CUSTOMER, ...(/\d{4,}/.test(q) ? { phone: q } : { name: q }) })} />
            {cust && !cust.id && (
              <div className="mt-3 rounded-xl bg-secondary/50 p-3">
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-navy">New customer · saved with the bill</p>
                <CustomerFields value={cust} onChange={setCust} compact />
              </div>
            )}
            {isB2B && (
              <div className="mt-3 rounded-xl border border-[#E8C977] bg-[#FFF9E8] p-3">
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#7A5200]">Business bill{cust?.company ? ` · ${cust.company}` : ""}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex flex-col gap-1 text-xs font-bold text-navy">PO number (optional)<input className={inp} value={po} onChange={(e) => setPo(e.target.value)} placeholder="PO/2026/118" /></label>
                  <label className="flex flex-col gap-1 text-xs font-bold text-navy">Payment terms<select className={inp} value={terms} onChange={(e) => setTerms(e.target.value)}>{["Due on receipt", "Net 7 days", "Net 15 days", "Net 30 days"].map((x) => <option key={x}>{x}</option>)}</select></label>
                  <label className="flex flex-col gap-1 text-xs font-bold text-navy">Due date<input type="date" className={inp} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
                </div>
              </div>
            )}
            {cust?.id && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs font-bold text-navy sm:col-span-2">Address on this bill<input className={inp} value={cust.address || ""} onChange={(e) => setCust({ ...cust, address: e.target.value })} placeholder="House no., street, area, town" /></label>
                <label className="flex flex-col gap-1 text-xs font-bold text-navy">GST number (business customers)<input className={inp} value={cust.gst_number || ""} onChange={(e) => setCust({ ...cust, gst_number: e.target.value.toUpperCase() })} /></label>
              </div>
            )}
          </Card>
          <Card title="Services">
            <div className="mb-3"><ServicePicker products={products} groups={GROUPS} onPick={addItem} /></div>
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
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">Fees and costs on this bill <span className="font-semibold normal-case tracking-normal text-amber-700">· already inside the prices, never added to the total · taken off for profit</span></p>
              {svcFees > 0 && <p className="mt-2 text-xs font-semibold text-amber-800">Government and official fees from the price list: {rupee2(svcFees)} (added automatically)</p>}
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                {[["govt_fees", "Other govt fees (₹)", "Shown on invoice"], ["printing_charges", "Printing (₹)", "Shown on invoice"], ["postal_charges", "Postal (₹)", "Shown on invoice"], ["agent_fees", "Agent fee (₹)", "Hidden · only for profit"]].map(([k, l, h]) => (
                  <label key={k} className="flex flex-col gap-1 text-xs font-bold text-navy">{l}<input className={inp} inputMode="decimal" value={extra[k]} onChange={(e) => setExtra({ ...extra, [k]: e.target.value })} /><span className={`text-[11px] font-semibold ${k === "agent_fees" ? "text-red-700" : "text-emerald-700"}`}>{h}</span></label>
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
