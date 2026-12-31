import { supabase } from '@/lib/supabase';

// Money rules, the same as the old DocuFast CRM:
// - Revenue = bills that are issued (paid or sent). Drafts, cancelled bills and quotations don't count.
// - The customer's total is the services (qty x rate) + GST - discount.
// - Govt + agent fees, printing and postal are DocuFast's own costs on that bill. They're never added to
//   the total or printed; they're taken off for profit. So is each service's own fee (application_fees).
export const REVENUE_STATUSES = ['paid', 'sent'];
export const isRevenue = (b) => b.document_type === 'invoice' && REVENUE_STATUSES.includes(b.status);

export function productMap(products) {
  const m = new Map();
  for (const p of products || []) { m.set(p.id, p); if (p.legacy_id) m.set(p.legacy_id, p); }
  return m;
}

/** The services' own fees on a bill (from each service's application_fees x quantity). */
export function productFees(bill, pmap) {
  return (bill.items || []).reduce((t, it) => {
    // New bills keep a snapshot of the service's fees on the line (govt_fee); old ones use the price list.
    const p = pmap.get(it.product_id);
    const fee = it.govt_fee != null ? Number(it.govt_fee) || 0 : (p?.application_fees || []).reduce((s, f) => s + (Number(f.amount) || 0), 0);
    return t + fee * (Number(it.quantity) || 1);
  }, 0);
}

/** Everything DocuFast pays out on a bill. */
export function billCosts(bill, pmap) {
  const govt = (Number(bill.govt_fees) || 0) + (Number(bill.agent_fees) || 0), printing = Number(bill.printing_charges) || 0, postal = Number(bill.postal_charges) || 0;
  const pf = productFees(bill, pmap);
  return { govt, printing, postal, productFees: pf, total: govt + printing + postal + pf };
}

export function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export const inRange = (date, from, to) => !!date && date >= from && date <= to;
export function monthRange(d) { const a = new Date(d.getFullYear(), d.getMonth(), 1), b = new Date(d.getFullYear(), d.getMonth() + 1, 0); return [ymd(a), ymd(b)]; }
export function weekRange(d) { const day = (d.getDay() + 6) % 7; const a = new Date(d); a.setDate(d.getDate() - day); const b = new Date(a); b.setDate(a.getDate() + 6); return [ymd(a), ymd(b)]; }
export const monthLabel = (d) => d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** Sum up a set of bills + expenses into the numbers every money page shows. */
export function summarize(bills, expenses, pmap) {
  let revenue = 0, govt = 0, printing = 0, postal = 0, pf = 0;
  for (const b of bills) { const c = billCosts(b, pmap); revenue += Number(b.total_amount) || 0; govt += c.govt; printing += c.printing; postal += c.postal; pf += c.productFees; }
  const exp = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const profit = revenue - govt - printing - postal - pf - exp;
  return { revenue, govt, printing, postal, productFees: pf, expenses: exp, profit, margin: revenue > 0 ? Math.round((profit / revenue) * 100) : 0, count: bills.length };
}

const BILL_COLS = 'id,document_type,invoice_number,customer_id,customer_name,customer_phone,date,total_amount,subtotal,total_gst,discount,advance_payment,status,payment_method,govt_fees,agent_fees,printing_charges,postal_charges,items,delivery_through';
/** One load of everything the money pages need (a few hundred rows; fast). */
export async function loadMoney() {
  const [b, e, p] = await Promise.all([
    supabase.from('biz_invoices').select(BILL_COLS).order('date', { ascending: false }).limit(10000),
    supabase.from('biz_expenses').select('id,title,date,amount,category,payment_method').order('date', { ascending: false }).limit(10000),
    supabase.from('biz_products').select('id,legacy_id,name,application_fees').limit(5000),
  ]);
  return { bills: b.data || [], expenses: e.data || [], products: p.data || [], pmap: productMap(p.data || []) };
}
