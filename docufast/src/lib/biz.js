import { supabase } from '@/lib/supabase';

// Data helpers for the CRM / bills / HR pages (tables from migration 033).
export const rupee = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const rupee2 = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const phone10 = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : d; };
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function two(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
function three(n) { return (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : ''); }
/** Indian-style amount in words: 1,48,736 -> "One Lakh Forty Eight Thousand Seven Hundred Thirty Six" */
export function amountInWords(amount) {
  let n = Math.round(Number(amount) || 0);
  if (n === 0) return 'Rupees Zero only';
  const parts = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(three(crore) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh');
  if (thousand) parts.push(two(thousand) + ' Thousand');
  if (n) parts.push(three(n));
  return 'Rupees ' + parts.join(' ') + ' only';
}

/** Totals for a bill from its lines and extra charges. Government fees carry no GST. */
export function billTotals(items, extra = {}) {
  let subtotal = 0, gst = 0, govt = 0, qty = 0;
  for (const it of items) {
    const q = Number(it.quantity) || 0, p = Number(it.unit_price) || 0;
    const line = q * p;
    subtotal += line;
    gst += line * (Number(it.gst_rate) || 0) / 100;
    govt += q * (Number(it.govt_fee) || 0);
    qty += q;
  }
  const charges = (Number(extra.printing_charges) || 0) + (Number(extra.postal_charges) || 0);
  // Old-CRM bills: government fees and printing/postal are already inside the item prices.
  if (extra.included) govt = Number(extra.govt_fees_included) || 0;
  const raw = subtotal + gst + (extra.included ? 0 : govt + charges) - (Number(extra.discount) || 0);
  const total = Math.round(raw);
  return { subtotal: round2(subtotal), total_gst: round2(gst), govt_fees: round2(govt), charges: round2(charges), round_off: round2(total - raw), total_amount: total, qty };
}

export async function getBusiness() {
  const { data } = await supabase.from('biz_settings').select('value').eq('key', 'business').maybeSingle();
  return data?.value || { name: 'DocuFast India' };
}

export const COLS = { invoices: 'id,document_type,invoice_number,customer_id,customer_name,customer_phone,date,total_amount,status,payment_method,advance_payment' };
