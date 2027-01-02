// The DocuFast UPI ID that pays straight into the HDFC account (Admin → Bill details → "Direct UPI ID").
// Empty = the direct UPI option is off and the Pay page shows the usual choices.
export async function getBusinessUpi(admin) {
  const { data } = await admin.from('biz_settings').select('value').eq('key', 'business').maybeSingle();
  const v = data?.value || {};
  const id = String(v.upi_direct_id || '').trim();
  if (!/^[\w.\-]{2,256}@[a-zA-Z][\w.]{1,64}$/.test(id)) return null;
  return { id, name: String(v.upi_direct_name || v.name || 'DocuFast India').trim().slice(0, 60) };
}
