// DF Rider (the print system's rider app) from the app's admin. Calls go through /api/print-admin/owner/delivery:
// this app checks you are an admin, the print system checks it is this app's live site. Riders are matched by
// the Gmail they sign in to DF Rider with (dfr_id = their DF Rider account).
import { supabase } from '@/lib/supabase';
import { phone10 } from '@/lib/biz';

async function call(body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/print-admin/owner/delivery', {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${data?.session?.access_token || ''}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `DF Rider answered ${r.status}`);
  return j;
}

/** DF Rider accounts (real riders only, not app testers' demo accounts). */
export async function dfRiders() {
  const j = await call();
  return (j.executives || []).filter((e) => !e.demo && !/\(demo\)\s*$/i.test(e.name || ''));
}

/** Create / update the rider's DF Rider account with their Gmail, then remember its id. */
export async function linkRider(r) {
  if (!r.email) throw new Error('Add the Gmail they sign in to DF Rider with.');
  if (!phone10(r.phone)) throw new Error('Add their 10-digit mobile number.');
  await call({ action: 'addExecutive', name: r.name, phone: phone10(r.phone), email: r.email });
  const ex = (await dfRiders()).find((e) => String(e.google_email || '').toLowerCase() === r.email.toLowerCase());
  if (!ex) throw new Error('DF Rider did not keep the rider. Try again.');
  await supabase.from('biz_riders').update({ dfr_id: ex.id }).eq('id', r.id);
  return ex.id;
}

/** Pay per office job (₹), kept in the business settings. */
export async function riderJobPay() {
  const { data } = await supabase.from('biz_settings').select('value').eq('key', 'rider_jobs').maybeSingle();
  const v = Number(data?.value?.pay);
  return Number.isFinite(v) && v >= 0 ? v : 30;
}

const due = (b) => (b.status === 'paid' ? 0 : Math.max(0, Number(b.total_amount) - Number(b.advance_payment || 0)));

/** Send a delivery register's bills to its rider's DF Rider app. -> { sent, skipped, error? } */
export async function sendRegisterToRider(regId) {
  const { data: reg } = await supabase.from('biz_delivery_registers').select('id,rider_id,rider_name,bill_ids,status').eq('id', regId).maybeSingle();
  if (!reg || reg.status !== 'out') return { sent: 0, skipped: 0 };
  const { data: rider } = await supabase.from('biz_riders').select('id,name,email,dfr_id').eq('id', reg.rider_id).maybeSingle();
  if (!rider?.dfr_id) return { sent: 0, skipped: reg.bill_ids.length, error: `${reg.rider_name || 'This rider'} is not linked to DF Rider yet. Add their Gmail in Delivery riders.` };
  const { data: bills } = await supabase.from('biz_invoices').select('id,invoice_number,docket_no,customer_name,customer_company,customer_phone,customer_address,total_amount,advance_payment,status,delivery_status,delivery_register_id').in('id', reg.bill_ids);
  const pay = await riderJobPay();
  let sent = 0, skipped = 0, error = null;
  for (const b of bills || []) {
    if (b.delivery_register_id !== reg.id || b.delivery_status !== 'out') { skipped++; continue; }
    try {
      await call({ action: 'manualJob', executiveId: rider.dfr_id, kind: 'bill_delivery', ref: b.invoice_number, scanCode: b.docket_no || b.invoice_number,
        name: b.customer_company || b.customer_name || 'Customer', phone: b.customer_phone, address: b.customer_address || '', collectRupees: due(b), payRupees: pay });
      await supabase.from('biz_invoices').update({ rider_sent_at: new Date().toISOString() }).eq('id', b.id);
      sent++;
    } catch (e) { error = e.message; skipped++; }
  }
  return { sent, skipped, error };
}

/** Take a bill's (or application's) open job off the rider's DF Rider app. Never throws. */
export async function cancelRiderJob(ref) {
  try { await call({ action: 'manualCancel', ref }); } catch { /* the office decides; DF Rider catches up */ }
}

/** Give an application order to a rider (deliver documents, or collect them). */
export async function sendApplicationJob({ app, kind, rider, name, phone, address, note }) {
  if (!rider?.dfr_id) throw new Error(`${rider?.name || 'This rider'} is not linked to DF Rider yet. Add their Gmail in Delivery riders.`);
  const pay = await riderJobPay();
  await call({ action: 'manualJob', executiveId: rider.dfr_id, kind, ref: app.reference, scanCode: app.reference, name, phone, address, collectRupees: 0, payRupees: pay, note });
  await supabase.from('biz_app_rider_jobs').update({ status: 'cancelled' }).eq('application_id', app.id).in('status', ['assigned', 'picked_up']);
  const { data, error } = await supabase.from('biz_app_rider_jobs').insert({ application_id: app.id, reference: app.reference, kind, rider_id: rider.id, rider_name: rider.name, name, phone, address }).select().single();
  if (error) throw error;
  return data;
}
