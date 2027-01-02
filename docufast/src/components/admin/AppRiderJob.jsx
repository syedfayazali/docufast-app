import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bike, Printer } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { dfAlert } from "@/lib/dialog";
import { getBusiness } from "@/lib/biz";
import { addressLines } from "@/lib/orders";
import { sendApplicationJob, cancelRiderJob } from "@/lib/dfRider";
import { barcodeSvgString } from "@/lib/code128";

/**
 * Application order → DF Rider. Deliver the finished documents (office → customer) or collect documents
 * (customer → office). The barcode is the order reference: print the label, stick it on the envelope (for a
 * collection, the rider takes it along and sticks it on the documents). The rider scans it at pick-up and at
 * hand-over in DF Rider; the status here updates by itself.
 */
const KIND = { app_delivery: "Deliver documents to the customer", app_collect: "Collect documents from the customer" };
const STATUS = { assigned: "With the rider · not picked up yet", picked_up: "Picked up", delivered: "Done", cancelled: "Cancelled" };
const inp = "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm";

export default function AppRiderJob({ app }) {
  const [riders, setRiders] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [biz, setBiz] = useState({});
  const [printing, setPrinting] = useState(false);
  const load = () => supabase.from("biz_app_rider_jobs").select("*").eq("application_id", app.id).order("created_date", { ascending: false }).limit(5).then(({ data }) => setJobs(data || []));
  useEffect(() => {
    load(); getBusiness().then(setBiz);
    supabase.from("biz_riders").select("id,name,phone,email,dfr_id,vehicle_no").eq("active", true).order("name").then(({ data }) => setRiders(data || []));
  }, [app.id]);
  useEffect(() => { const t = setInterval(load, 30000); return () => clearInterval(t); }, [app.id]);
  const start = () => { setF({ kind: "app_delivery", rider: "", name: app.customer_name || "", phone: app.customer_mobile || "", address: addressLines(app).join(", "), note: "" }); setOpen(true); };
  const send = async () => {
    const rider = riders.find((r) => r.id === f.rider);
    if (!rider) return dfAlert("Pick the rider.");
    if (String(f.address).trim().length < 5) return dfAlert("Enter the customer's address.");
    setBusy(true);
    try { await sendApplicationJob({ app, kind: f.kind, rider, name: f.name, phone: f.phone, address: f.address, note: f.note }); setOpen(false); load(); }
    catch (e) { dfAlert(e.message); } finally { setBusy(false); }
  };
  const cancel = async (j) => {
    await cancelRiderJob(app.reference);
    await supabase.from("biz_app_rider_jobs").update({ status: "cancelled" }).eq("id", j.id);
    load();
  };
  const printLabel = () => { setPrinting(true); setTimeout(() => { window.print(); setPrinting(false); }, 80); };
  const cur = jobs.find((j) => ["assigned", "picked_up"].includes(j.status));

  return (
    <div className="mx-auto mt-4 max-w-2xl rounded-2xl border border-border bg-white p-4 shadow-card print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <Bike className="h-5 w-5 text-navy" /><b className="flex-1 text-navy">Rider</b>
        <button type="button" onClick={printLabel} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-bold text-navy"><Printer className="h-4 w-4" /> Print barcode label</button>
        {!open && <button type="button" onClick={start} className="h-9 rounded-lg bg-navy px-3 text-xs font-bold text-white">{cur ? "Give to another rider" : "Give to a rider"}</button>}
      </div>
      {jobs.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {jobs.map((j) => (
            <li key={j.id} className={`flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 ${j.status === "cancelled" ? "bg-secondary/40 text-muted-foreground" : "bg-sky-50"}`}>
              <span className="flex-1"><b>{KIND[j.kind]}</b> · {j.rider_name}<span className="block text-xs">{STATUS[j.status]}{j.picked_at ? ` · picked up ${new Date(j.picked_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}{j.delivered_at ? ` · done ${new Date(j.delivered_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}</span></span>
              {["assigned", "picked_up"].includes(j.status) && <button type="button" onClick={() => cancel(j)} className="h-8 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-bold text-red-700">Cancel</button>}
            </li>
          ))}
        </ul>
      )}
      {open && f && (
        <div className="mt-3 grid gap-2 rounded-xl bg-secondary/40 p-3">
          <div className="grid gap-1.5 sm:grid-cols-2">
            {Object.entries(KIND).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })} className={`rounded-lg px-3 py-2 text-left text-sm font-bold ${f.kind === k ? "border-2 border-navy bg-[#FFF6DE] text-navy" : "border border-border bg-white text-navy"}`}>{l}</button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-xs font-bold text-navy">Rider
            <select className={inp} value={f.rider} onChange={(e) => setF({ ...f, rider: e.target.value })}>
              <option value="">Pick a rider…</option>
              {riders.map((r) => <option key={r.id} value={r.id} disabled={!r.dfr_id}>{r.name}{r.dfr_id ? "" : " (add their Gmail first)"}</option>)}
            </select>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Customer name<input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Mobile<input className={inp} inputMode="numeric" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          </div>
          <label className="flex flex-col gap-1 text-xs font-bold text-navy">Address<textarea rows={2} className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <label className="flex flex-col gap-1 text-xs font-bold text-navy">Note for the rider (optional)<input className={inp} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={f.kind === "app_collect" ? "e.g. collect original Aadhaar and 2 photos" : "e.g. hand only to the applicant"} /></label>
          <p className="text-xs text-muted-foreground">The barcode is <b className="font-mono">{app.reference}</b>. {f.kind === "app_collect" ? "Give the rider the printed label; they stick it on the documents and scan it at the customer, then again at the office." : "Stick the printed label on the envelope; the rider scans it when taking it and again at the customer's door."}</p>
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={send} className="h-10 flex-1 rounded-lg bg-navy text-sm font-bold text-white disabled:opacity-60">{busy ? "Sending…" : "Send to the rider's DF Rider app"}</button><button type="button" onClick={() => setOpen(false)} className="h-10 rounded-lg border border-border bg-white px-3 text-sm font-bold text-navy">Cancel</button></div>
        </div>
      )}
      {printing && <AppLabelPrint app={app} biz={biz} f={f} />}
    </div>
  );
}

// One barcode label for the order (A6 size, top-left of an A4 sheet).
function AppLabelPrint({ app, biz, f }) {
  const name = f?.name || app.customer_name, phone = f?.phone || app.customer_mobile, addr = f?.address || addressLines(app).join(", ");
  return createPortal(
    <div className="app-label-root">
      <div style={{ width: "105mm", height: "148mm", border: "1px dashed #9AA5BD", padding: "4mm", fontFamily: "Arial, sans-serif", color: "#0F1B3D", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #0B2A5B", paddingBottom: "1.5mm" }}>
          <span style={{ position: "relative", paddingRight: 10 }}><img src="/brand/docufast-logo.webp" alt="" style={{ height: 30 }} /><sup style={{ position: "absolute", right: 0, top: 2, fontSize: 9, fontWeight: 700 }}>™</sup></span>
          <div style={{ textAlign: "right" }}><div style={{ fontWeight: 800, letterSpacing: "0.15em", fontSize: "10pt", color: "#0B2A5B" }}>{f?.kind === "app_collect" ? "DOCUMENTS · COLLECT" : "DOCUMENTS · DELIVER"}</div><div style={{ fontSize: "8pt" }}>{app.service_name}</div></div>
        </div>
        <div style={{ margin: "3mm 4mm 0", height: "16mm" }} dangerouslySetInnerHTML={{ __html: barcodeSvgString(app.reference) }} />
        <div style={{ textAlign: "center", fontFamily: "monospace", fontWeight: 700, fontSize: "11pt", letterSpacing: "0.08em" }}>{app.reference}</div>
        <div style={{ marginTop: "3mm", flex: 1, border: "1px solid #0F1B3D", borderRadius: 3, padding: "3mm" }}>
          <div style={{ fontSize: "7.5pt", fontWeight: 700, letterSpacing: "0.15em", color: "#0B2A5B" }}>{f?.kind === "app_collect" ? "COLLECT FROM" : "DELIVER TO"}</div>
          <div style={{ fontSize: "17pt", fontWeight: 800, marginTop: 2 }}>{name}</div>
          {phone && <div style={{ fontSize: "13pt", fontWeight: 700 }}>☎ {phone}</div>}
          <div style={{ fontSize: "12pt", marginTop: "2mm", lineHeight: 1.35 }}>{addr || "________________________"}</div>
        </div>
        <div style={{ marginTop: "2mm", fontSize: "7.5pt", color: "#55627F" }}><b style={{ color: "#0B2A5B" }}>{f?.kind === "app_collect" ? "Bring to" : "From"}:</b> {biz.name || "DocuFast India"}, {biz.address} · {biz.phone}</div>
      </div>
      <style>{`.app-label-root{display:none}@media print{@page{size:A4 portrait;margin:8mm}html,body{background:#fff!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}body>*:not(.app-label-root){display:none!important}.app-label-root{display:block}.app-label-root svg{width:100%;height:100%}}`}</style>
    </div>, document.body);
}
