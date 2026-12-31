import React, { useEffect, useMemo, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, StatGrid, Stat, Empty, SearchBox, Toolbar } from "@/components/admin/ui";
import { Truck, Plus, Printer, ExternalLink, Pencil, Trash2, Barcode, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { fmtDate, todayISO, phone10 } from "@/lib/biz";
import { barcodeSvgString } from "@/lib/code128";

// Courier parcels, the same as the old CRM's Shipments: DFI barcode, tracking, status, month report, labels.
export const COURIERS = {
  india_post: { label: "India Post", track: (n) => `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?article=${encodeURIComponent(n)}` },
  dtdc: { label: "DTDC", track: (n) => `https://www.dtdc.in/track.asp?trackno=${encodeURIComponent(n)}` },
  bluedart: { label: "Blue Dart", track: (n) => `https://www.bluedart.com/trackdart?trackfor=0&tracknum=${encodeURIComponent(n)}` },
  delhivery: { label: "Delhivery", track: (n) => `https://www.delhivery.com/track/package/${encodeURIComponent(n)}` },
  professional_couriers: { label: "Professional Couriers", track: (n) => `https://www.tpcindia.com/track.aspx?track=${encodeURIComponent(n)}` },
  other: { label: "Other", track: null },
};
const STATUS = [["booked", "Booked", "sky"], ["in_transit", "On the way", "amber"], ["out_for_delivery", "Out for delivery", "violet"], ["delivered", "Delivered", "green"], ["returned", "Returned", "red"]];
const stOf = (k) => STATUS.find((s) => s[0] === k) || STATUS[0];
const inp = "h-11 rounded-xl border border-border bg-white px-3 text-base font-medium";

function nextDfi(rows) {
  const yy = String(new Date().getFullYear()).slice(-2);
  let max = 0;
  for (const r of rows) { const m = String(r.dfi_barcode || "").match(/^DFI(\d{2})(\d+)$/); if (m && m[1] === yy) max = Math.max(max, Number(m[2])); }
  return `DFI${yy}${String(max + 1).padStart(5, "0")}`;
}
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function printHtml(title, body, page = "A4") {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return dfAlert("Allow pop-ups for this site to print.");
  w.document.write(`<!doctype html><html><head><title>${esc(title)}</title><style>@page{size:${page};margin:10mm}body{font-family:Inter,Arial,sans-serif;color:#0F1B3D;margin:0}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border-bottom:1px solid #D5DCE8;padding:6px 5px;text-align:left}th{font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:#6B7896}</style></head><body>${body}<script>window.onload=()=>{window.print();}</script></body></html>`);
  w.document.close();
}
function printLabel(s, copies = 1) {
  const code = s.dfi_barcode || s.tracking_number || "";
  const one = `<div style="width:90mm;height:36mm;border:0.2mm dashed #999;padding:2mm 3mm;box-sizing:border-box;display:inline-flex;flex-direction:column;margin:0 4mm 4mm 0;page-break-inside:avoid;vertical-align:top">${barcodeSvgString(code, "17mm")}<div style="text-align:center;font-size:11pt;font-weight:700;letter-spacing:2pt;margin-top:1mm">${esc(code)}</div><div style="text-align:center;font-size:7.5pt;margin-top:.5mm">${esc([s.customer_name, s.customer_phone].filter(Boolean).join(" · "))}</div></div>`;
  printHtml(`Label ${code}`, `<div style="padding:4mm">${one.repeat(Math.max(1, Math.min(60, copies)))}</div>`);
}

export default function BizShipments() {
  const { can } = useStaffAccess();
  const [rows, setRows] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [f, setF] = useState(null);
  const [q, setQ] = useState("");
  const [st, setSt] = useState("all");
  const [month, setMonth] = useState("all");
  const load = () => supabase.from("biz_shipments").select("*").order("booked_date", { ascending: false }).order("created_date", { ascending: false }).limit(5000).then(({ data }) => setRows(data || []));
  useEffect(() => {
    load();
    supabase.from("biz_customers").select("id,name,phone,company,customer_type").order("name").limit(5000).then(({ data }) => setCustomers(data || []));
  }, []);
  useEffect(() => { if (f) window.scrollTo({ top: 0, behavior: "smooth" }); }, [f?.id, !!f]);

  const all = rows || [];
  const monthRows = month === "all" ? all : all.filter((r) => String(r.booked_date || "").startsWith(month));
  const list = useMemo(() => monthRows.filter((r) => st === "all" || r.status === st || (st === "moving" && ["in_transit", "out_for_delivery"].includes(r.status))).filter((r) => {
    const s = q.trim().toLowerCase();
    return !s || [r.dfi_barcode, r.tracking_number, r.customer_name, r.customer_phone, r.invoice_number].some((x) => String(x || "").toLowerCase().includes(s));
  }), [monthRows, st, q]);
  const cnt = (fn) => monthRows.filter(fn).length;
  const shiftMonth = (n) => { const [y, m] = (month === "all" ? todayISO().slice(0, 7) : month).split("-").map(Number); if (month === "all") n = n < 0 ? 0 : n; const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
  const monthName = month === "all" ? "All months" : new Date(month + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  const save = async (e) => {
    e.preventDefault();
    if (!f.tracking_number && !f.customer_name) return dfAlert("Add a tracking number or the customer's name.");
    const row = { courier: f.courier, tracking_number: (f.tracking_number || "").trim().toUpperCase() || null, customer_name: f.customer_name || null, customer_phone: phone10(f.customer_phone) || null,
      invoice_number: (f.invoice_number || "").trim().toUpperCase() || null, status: f.status, booked_date: f.booked_date || todayISO(), notes: f.notes || null,
      delivered_date: f.status === "delivered" ? f.delivered_date || todayISO() : null, dfi_barcode: f.dfi_barcode || nextDfi(all) };
    const { error } = f.id ? await supabase.from("biz_shipments").update(row).eq("id", f.id) : await supabase.from("biz_shipments").insert(row);
    if (error) return dfAlert(error.message);
    setF(null); load();
  };
  const setStatus = async (r, status) => {
    const { error } = await supabase.from("biz_shipments").update({ status, delivered_date: status === "delivered" ? todayISO() : null }).eq("id", r.id);
    if (error) return dfAlert(error.message);
    load();
  };
  const del = async (r) => {
    if (!(await dfConfirm(`Delete the parcel ${r.dfi_barcode || r.tracking_number || ""} for ${r.customer_name || "this customer"}? This can't be undone.`))) return;
    const { error } = await supabase.from("biz_shipments").delete().eq("id", r.id);
    if (error) return dfAlert(error.message);
    load();
  };
  const printMonth = () => {
    const rowsHtml = monthRows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.dfi_barcode)}</td><td>${esc(r.tracking_number)}</td><td>${esc(COURIERS[r.courier]?.label || r.courier)}</td><td>${esc(r.customer_name)}<br><span style="color:#6B7896">${esc(r.customer_phone)}</span></td><td>${esc(r.invoice_number)}</td><td>${esc(fmtDate(r.booked_date))}</td><td>${esc(stOf(r.status)[1])}</td></tr>`).join("");
    printHtml(`Parcels ${monthName}`, `<div style="padding:4mm"><div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0B2A5B;padding-bottom:6px"><div><img src="${location.origin}/brand/docufast-logo.webp" style="height:40px"><div style="font-size:10px;color:#55627F">Mahabubnagar Branch</div></div><div style="text-align:right"><div style="font-size:16px;font-weight:800">Parcel register</div><div style="font-size:11px">${esc(monthName)}</div></div></div>
      <p style="font-size:11px">Total ${monthRows.length} · Delivered ${cnt((r) => r.status === "delivered")} · On the way ${cnt((r) => ["in_transit", "out_for_delivery"].includes(r.status))} · Returned ${cnt((r) => r.status === "returned")}</p>
      <table><thead><tr><th>#</th><th>DFI barcode</th><th>Tracking no.</th><th>Courier</th><th>Customer</th><th>Bill</th><th>Booked</th><th>Status</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="8">No parcels this month.</td></tr>'}</tbody></table></div>`);
  };

  return (
    <AdminLayout title="Courier parcels" subtitle="Parcels sent by India Post and couriers: DFI barcode, tracking, status and the monthly register." wide
      action={(
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={printMonth} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy"><Printer className="h-4 w-4" /> Monthly register</button>
          {can("orders", "act") && <button type="button" onClick={() => setF({ courier: "india_post", status: "booked", booked_date: todayISO() })} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Book a parcel</button>}
        </div>
      )}>
      {f && (
        <Card title={f.id ? `Edit parcel ${f.dfi_barcode || ""}` : "Book a parcel"} className="mb-4">
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Customer (pick or type)
              <input className={inp} list="ship-customers" value={f.customer_name || ""} onChange={(e) => { const c = customers.find((x) => x.name === e.target.value); setF({ ...f, customer_name: e.target.value, customer_phone: c?.phone || f.customer_phone }); }} />
              <datalist id="ship-customers">{customers.map((c) => <option key={c.id} value={c.name}>{c.company || c.phone || ""}</option>)}</datalist>
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Phone<input className={inp} inputMode="tel" value={f.customer_phone || ""} onChange={(e) => setF({ ...f, customer_phone: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Bill number (optional)<input className={inp} value={f.invoice_number || ""} onChange={(e) => setF({ ...f, invoice_number: e.target.value })} placeholder="DF-0142" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Courier<select className={inp} value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })}>{Object.entries(COURIERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Tracking number<input className={inp} value={f.tracking_number || ""} onChange={(e) => setF({ ...f, tracking_number: e.target.value.toUpperCase() })} placeholder="EY123456789IN" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Booked on<input type="date" className={inp} value={f.booked_date || ""} onChange={(e) => setF({ ...f, booked_date: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Status<select className={inp} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy sm:col-span-2">Notes<input className={inp} value={f.notes || ""} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Contents, weight, address…" /></label>
            <p className="text-xs text-muted-foreground sm:col-span-2">DFI barcode: <b className="text-navy">{f.dfi_barcode || nextDfi(all)}</b> {f.dfi_barcode ? "" : "(given when saved)"}</p>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setF(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-bold text-navy">Cancel</button><button className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white">Save</button></div>
          </form>
        </Card>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-navy"><ChevronLeft className="h-4 w-4" /></button>
        <span className="flex h-10 min-w-[150px] items-center justify-center rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy">{monthName}</span>
        <button type="button" aria-label="Next month" disabled={month === "all" || month >= todayISO().slice(0, 7)} onClick={() => shiftMonth(1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-navy disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
        {month !== "all" && <button type="button" onClick={() => setMonth("all")} className="h-10 rounded-xl px-3 text-sm font-bold text-blue-700">All months</button>}
        <span className="text-xs text-muted-foreground">{all.length} parcels in all</span>
      </div>
      <StatGrid className="mb-4">
        <Stat label={month === "all" ? "All parcels" : "Parcels this month"} value={rows ? monthRows.length : "…"} icon={Truck} />
        <Stat label="On the way" value={rows ? cnt((r) => ["booked", "in_transit", "out_for_delivery"].includes(r.status)) : "…"} tone="amber" />
        <Stat label="Delivered" value={rows ? cnt((r) => r.status === "delivered") : "…"} tone="green" />
        <Stat label="Returned" value={rows ? cnt((r) => r.status === "returned") : "…"} tone="red" />
      </StatGrid>
      <Toolbar>
        <select aria-label="Status" value={st} onChange={(e) => setSt(e.target.value)} className="h-10 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-navy">
          <option value="all">All statuses</option><option value="booked">Booked</option><option value="moving">On the way</option><option value="delivered">Delivered</option><option value="returned">Returned</option>
        </select>
        <SearchBox value={q} onChange={setQ} placeholder="Barcode, tracking no., customer, phone or bill" />
      </Toolbar>
      <Card flush className="mt-3">
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : list.length === 0 ? <Empty icon={Truck} title={`No parcels in ${monthName}`} text="Try another month or clear the search." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">DFI barcode</th><th className="px-2 py-2">Tracking no.</th><th className="px-2 py-2">Courier</th><th className="px-2 py-2">Customer</th><th className="px-2 py-2">Booked</th><th className="px-2 py-2">Status</th><th className="px-4 py-2 text-right">Actions</th></tr></thead>
              <tbody>
                {list.map((r) => {
                  const s = stOf(r.status); const c = COURIERS[r.courier] || COURIERS.other;
                  return (
                    <tr key={r.id} className="border-t border-border hover:bg-secondary/50">
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-navy">{r.dfi_barcode || "—"}</td>
                      <td className="px-2 py-2.5 font-mono text-xs">{r.tracking_number || "—"}</td>
                      <td className="px-2 py-2.5 text-muted-foreground">{c.label}</td>
                      <td className="max-w-[220px] px-2 py-2.5"><span className="block truncate font-semibold text-navy">{r.customer_name || "—"}</span><span className="block text-xs text-muted-foreground">{[r.customer_phone, r.invoice_number].filter(Boolean).join(" · ")}</span></td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-muted-foreground">{fmtDate(r.booked_date)}</td>
                      <td className="px-2 py-2.5">
                        {can("orders", "act") ? (
                          <select aria-label="Status" value={r.status} onChange={(e) => setStatus(r, e.target.value)} className="h-8 rounded-lg border border-border bg-white px-2 text-xs font-bold">{STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                        ) : <Badge tone={s[2]}>{s[1]}</Badge>}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-1">
                          {c.track && r.tracking_number && <a href={c.track(r.tracking_number)} target="_blank" rel="noopener" title="Track" className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs font-bold text-blue-700"><ExternalLink className="h-3.5 w-3.5" /> Track</a>}
                          <button type="button" title="Print barcode label" onClick={() => printLabel(r)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-navy"><Barcode className="h-4 w-4" /></button>
                          {can("orders", "act") && <button type="button" title="Edit" onClick={() => setF({ ...r })} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-navy"><Pencil className="h-3.5 w-3.5" /></button>}
                          {can("orders", "manage") && <button type="button" title="Delete" onClick={() => del(r)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminLayout>
  );
}
