// A DF Rider scan of an office job (from the print system, see api/print-push.js): picked up or delivered.
// Bills: saved as a tracking event and shown in the delivery register (delivered = ticked off there).
// Application jobs: the job's status and times.
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export async function riderEvent(admin, ev) {
  const kind = String(ev?.kind || ''), event = String(ev?.event || '');
  const ref = clean(ev?.ref, 60), code = clean(ev?.code, 60).toUpperCase(), rider = clean(ev?.rider, 60) || null;
  const at = !Number.isNaN(Date.parse(ev?.at)) ? new Date(ev.at).toISOString() : new Date().toISOString();
  if (!['picked_up', 'delivered'].includes(event) || !ref) return { ok: false, error: 'bad event' };

  if (kind === 'bill_delivery') {
    let { data: b } = await admin.from('biz_invoices').select('id,delivery_status').eq('document_type', 'invoice').ilike('docket_no', code).limit(1).maybeSingle();
    if (!b) ({ data: b } = await admin.from('biz_invoices').select('id,delivery_status').eq('document_type', 'invoice').ilike('invoice_number', ref).limit(1).maybeSingle());
    if (!b) return { ok: false, error: 'no bill' };
    await admin.from('biz_delivery_events').insert({ bill_id: b.id, event, rider_name: rider, note: 'Scanned in DF Rider', at });
    if (event === 'delivered') await admin.from('biz_invoices').update({ delivery_status: 'delivered' }).eq('id', b.id);
    else if (b.delivery_status !== 'delivered') await admin.from('biz_invoices').update({ delivery_status: 'out' }).eq('id', b.id);
    return { ok: true };
  }
  if (kind === 'app_delivery' || kind === 'app_collect') {
    const { data: j } = await admin.from('biz_app_rider_jobs').select('id').eq('reference', ref).eq('kind', kind).neq('status', 'cancelled')
      .order('created_date', { ascending: false }).limit(1).maybeSingle();
    if (!j) return { ok: false, error: 'no job' };
    await admin.from('biz_app_rider_jobs').update(event === 'delivered' ? { status: 'delivered', delivered_at: at } : { status: 'picked_up', picked_at: at }).eq('id', j.id);
    return { ok: true };
  }
  return { ok: false, error: 'unknown kind' };
}
