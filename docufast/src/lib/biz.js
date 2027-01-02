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

/** Totals for a bill, the same as the old CRM: services (qty x rate) + GST - discount.
 *  Government fees, printing and postal are already inside the prices (shown on the invoice as "includes");
 *  with the hidden agent fee they're taken off for profit, never added here. */
// Delivered orders (doorstep or courier): delivery ₹40 and packing & handling ₹25, both free when the
// services come to ₹500 or more. Counter pickups pay neither. The invoice shows the normal price struck
// through with FREE, so the customer sees what they saved.
export const SHIP = { delivery: 40, packing: 25, freeFrom: 500 };
export function shipFees(subtotal, delivery) {
  if (!delivery || delivery === 'self_pickup') return null;
  const free = Number(subtotal) >= SHIP.freeFrom;
  return { free, delivery_charge: free ? 0 : SHIP.delivery, packing_charge: free ? 0 : SHIP.packing };
}

export function billTotals(items, extra = {}) {
  let subtotal = 0, gst = 0, qty = 0;
  for (const it of items) {
    const q = Number(it.quantity) || 0, p = Number(it.unit_price) || 0;
    subtotal += q * p;
    gst += (q * p * (Number(it.gst_rate) || 0)) / 100;
    qty += q;
  }
  const raw = subtotal + gst - (Number(extra.discount) || 0) + (Number(extra.delivery_charge) || 0) + (Number(extra.packing_charge) || 0);
  const total = Math.round(raw);
  const costs = (Number(extra.govt_fees) || 0) + (Number(extra.agent_fees) || 0) + (Number(extra.printing_charges) || 0) + (Number(extra.postal_charges) || 0);
  return { subtotal: round2(subtotal), total_gst: round2(gst), round_off: round2(total - raw), total_amount: total, qty, costs: round2(costs) };
}

export async function getBusiness() {
  const { data } = await supabase.from('biz_settings').select('value').eq('key', 'business').maybeSingle();
  const DEFAULT = { name: 'DocuFast India', branch: 'Mahabubnagar', tagline: 'Documents Made Easy, Delivered To You.', address: 'SRYN086, B.K. Reddy Colony, Mahabubnagar, Telangana 509001', phone: '83749 68022', email: 'docufast.india@gmail.com', website: 'docufastindia.com', instagram: '@docufast.india' };
  const v = { ...DEFAULT, ...Object.fromEntries(Object.entries(data?.value || {}).filter(([, x]) => x !== '' && x != null)) };
  if (v.upi_id) v.upi_id = String(v.upi_id).trim();
  return v;
}

export const COLS = { invoices: 'id,document_type,invoice_number,customer_id,customer_name,customer_phone,customer_company,customer_type,date,due_date,total_amount,status,payment_method,advance_payment' };
