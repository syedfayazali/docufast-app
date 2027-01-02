import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge } from "@/components/admin/ui";
import { ScanLine, Camera, CameraOff, Package, Truck, Home, RotateCcw, MessageCircle, ClipboardList, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert } from "@/lib/dialog";
import { rupee } from "@/lib/biz";
import { STATUS_LABEL, waUpdateUrl } from "@/lib/tracking";

/**
 * Scan parcels. Scan the barcode on a delivery label (USB scanner, or the phone camera) to update
 * tracking: In-scan = packed at the office; Out-scan = handed to a rider (scan them all, then one tap
 * makes the delivery register); Delivered; Returned. Each scan is saved with the time, and the
 * customer sees it on their tracking link. Send them a WhatsApp update from the scan result.
 */
const MODES = {
  in_scan: { label: "In-scan", note: "Packed at the office", icon: Package, tone: "bg-sky-700" },
  out_scan: { label: "Out-scan", note: "Hand over to a rider", icon: Truck, tone: "bg-[#9A5B00]" },
  delivered: { label: "Delivered", note: "Rider delivered it", icon: Home, tone: "bg-emerald-700" },
  returned: { label: "Returned", note: "Came back undelivered", icon: RotateCcw, tone: "bg-red-700" },
};
const COLS = "id,invoice_number,docket_no,customer_name,customer_company,customer_phone,customer_address,total_amount,advance_payment,status,delivery_status,track_key,delivery_through";
const dueOf = (b) => (b.status === "paid" ? 0 : Math.max(0, Number(b.total_amount) - Number(b.advance_payment || 0)));

async function findBill(code) {
  const c = code.trim();
  let { data } = await supabase.from("biz_invoices").select(COLS).eq("document_type", "invoice").neq("status", "cancelled").ilike("docket_no", c).limit(1);
  if (!data?.length) ({ data } = await supabase.from("biz_invoices").select(COLS).eq("document_type", "invoice").neq("status", "cancelled").ilike("invoice_number", c).limit(1));
  return data?.[0] || null;
}
function beep(ok = true) {
  try {
    navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
    const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(); const g = a.createGain();
    o.frequency.value = ok ? 1250 : 330; g.gain.value = 0.08; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + (ok ? 0.09 : 0.25));
  } catch { /* no sound */ }
}

export default function BizScan() {
  const navigate = useNavigate();
  const { can } = useStaffAccess();
  const [mode, setMode] = useState("in_scan");
  const [code, setCode] = useState("");
  const [log, setLog] = useState([]);       // scan results, newest first
  const [basket, setBasket] = useState([]); // out-scan: bills picked for the rider
  const [riders, setRiders] = useState([]);
  const [rider, setRider] = useState("");
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const last = useRef({ code: "", at: 0 });
  useEffect(() => { supabase.from("biz_riders").select("id,name,phone,vehicle_no").eq("active", true).order("name").then(({ data }) => setRiders(data || [])); }, []);
  useEffect(() => { inputRef.current?.focus(); }, [mode]);

  const scan = async (raw) => {
    const c = String(raw || "").trim().toUpperCase();
    if (!c) return;
    const now = Date.now();
    if (c === last.current.code && now - last.current.at < 3000) return; // the same label read twice
    last.current = { code: c, at: now };
    setCode("");
    if (mode === "out_scan") {
      const b = await findBill(c);
      if (!b) { beep(false); return setLog((l) => [{ id: now, code: c, error: "No bill with this barcode" }, ...l]); }
      if (basket.some((x) => x.id === b.id)) { beep(false); return setLog((l) => [{ id: now, code: c, error: `${b.invoice_number} is already in the list` }, ...l]); }
      if (b.delivery_status === "out") { beep(false); return setLog((l) => [{ id: now, code: c, error: `${b.invoice_number} is already out with a rider` }, ...l]); }
      if (b.delivery_status === "delivered") { beep(false); return setLog((l) => [{ id: now, code: c, error: `${b.invoice_number} is already delivered` }, ...l]); }
      beep(); setBasket((x) => [...x, b]);
      return setLog((l) => [{ id: now, code: c, bill: { ...b, due: dueOf(b) }, note: "Added for the rider" }, ...l]);
    }
    const { data, error } = await supabase.rpc("record_delivery_scan", { p_code: c, p_event: mode });
    if (error) { beep(false); return setLog((l) => [{ id: now, code: c, error: error.message.replace(/^.*?: /, "") }, ...l]); }
    beep();
    setLog((l) => [{ id: now, code: c, bill: data, note: MODES[mode].note }, ...l]);
  };

  const scanRef = useRef(scan);
  scanRef.current = scan; // the camera always uses the current mode and list
  const handOver = async () => {
    if (!basket.length) return dfAlert("Scan the parcels going out first.");
    if (!rider) return dfAlert("Pick the delivery rider.");
    setBusy(true);
    const { data, error } = await supabase.rpc("create_delivery_register", { p_bill_ids: basket.map((b) => b.id), p_rider_id: rider });
    setBusy(false);
    if (error) return dfAlert(error.message);
    navigate(`/admin-deliveries/${data}?send=1`);
  };

  return (
    <AdminLayout title="Scan parcels" subtitle="Scan the barcode on the delivery label to update tracking. Works with a USB barcode scanner or the phone camera." wide>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Object.entries(MODES).map(([k, m]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(k); setLog([]); }}
            className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left ${mode === k ? `${m.tone} text-white shadow-card` : "border border-border bg-white text-navy"}`}>
            <m.icon className="h-6 w-6 shrink-0" /><span><span className="block text-base font-extrabold">{m.label}</span><span className={`block text-xs ${mode === k ? "text-white/80" : "text-muted-foreground"}`}>{m.note}</span></span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-3">
          <Card title={`${MODES[mode].label} · scan a label`}>
            {mode === "out_scan" && (
              <label className="mb-3 flex flex-col gap-1 text-xs font-bold text-navy">Delivery rider
                <select value={rider} onChange={(e) => setRider(e.target.value)} className="h-11 rounded-xl border border-border bg-white px-3 text-base font-medium">
                  <option value="">Pick a rider…</option>
                  {riders.map((r) => <option key={r.id} value={r.id}>{r.name}{r.vehicle_no ? ` · ${r.vehicle_no}` : ""}</option>)}
                </select>
                {!riders.length && <Link to="/admin-deliveries?tab=riders" className="text-xs font-bold text-blue-700">Add a rider first</Link>}
              </label>
            )}
            <form onSubmit={(e) => { e.preventDefault(); scan(code); }} className="flex gap-2">
              <div className="relative flex-1"><ScanLine className="absolute left-3 top-3.5 h-5 w-5 text-muted-foreground" />
                <input ref={inputRef} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scan, or type DFI/DEL/… or DF-0143 and press Enter" className="h-12 w-full rounded-xl border-2 border-navy/30 pl-10 pr-3 font-mono text-base focus:border-navy" autoComplete="off" /></div>
              <button type="submit" disabled={!can("crm", "act")} className="h-12 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-50">Enter</button>
              <button type="button" onClick={() => setCam(!cam)} className="inline-flex h-12 items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy">{cam ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}<span className="hidden sm:inline">{cam ? "Stop" : "Camera"}</span></button>
            </form>
            {cam && <CameraScanner onCode={(c) => scanRef.current(c)} onClose={() => setCam(false)} />}
            <p className="mt-2 text-xs text-muted-foreground">A USB scanner types the code and presses Enter for you: keep the cursor in the box. The same label read twice within 3 seconds is counted once.</p>
          </Card>
          <Card flush title={`Scans${log.length ? ` (${log.length})` : ""}`}>
            {log.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Scanned parcels show here.</p> : (
              <ul className="divide-y divide-border">
                {log.map((r) => (
                  <li key={r.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 text-sm ${r.error ? "bg-red-50" : ""}`}>
                    {r.error ? <><X className="h-5 w-5 text-red-700" /><span className="font-mono font-bold">{r.code}</span><span className="font-semibold text-red-700">{r.error}</span></> : <>
                      <span className="min-w-0 flex-1"><span className="block font-bold text-navy">{r.bill.customer_name || r.bill.customer_company} · <Link to={`/admin-bills/${r.bill.id}`} className="text-blue-700 hover:underline">{r.bill.invoice_number}</Link></span><span className="font-mono text-xs text-muted-foreground">{r.bill.docket_no || r.code}</span></span>
                      <Badge tone={r.bill.delivery_status === "delivered" ? "green" : r.bill.delivery_status === "returned" ? "red" : "sky"}>{mode === "out_scan" ? r.note : STATUS_LABEL[r.bill.delivery_status] || r.note}</Badge>
                      {mode !== "out_scan" && r.bill.customer_phone && <a href={waUpdateUrl(r.bill)} target="_blank" rel="noopener" className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-bold text-white"><MessageCircle className="h-3.5 w-3.5" /> Update customer</a>}
                    </>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        {mode === "out_scan" && (
          <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
            <Card title={`Going out with the rider (${basket.length})`}>
              {basket.length === 0 ? <p className="text-sm text-muted-foreground">Scan each parcel you hand over.</p> : (
                <ul className="mb-3 divide-y divide-border rounded-xl border border-border">
                  {basket.map((b) => (
                    <li key={b.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate"><b className="text-navy">{b.invoice_number}</b> · {b.customer_company || b.customer_name}</span>
                      <span className="text-xs font-bold tabular-nums">{dueOf(b) > 0 ? rupee(dueOf(b)) : "Paid"}</span>
                      <button type="button" aria-label={`Remove ${b.invoice_number}`} onClick={() => setBasket((x) => x.filter((y) => y.id !== b.id))} className="text-muted-foreground hover:text-red-700"><X className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" disabled={busy || !basket.length} onClick={handOver} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy text-base font-bold text-white disabled:opacity-50"><ClipboardList className="h-5 w-5" /> {busy ? "Making…" : `Hand over ${basket.length || ""} & make register`}</button>
              <p className="mt-2 text-center text-xs text-muted-foreground">Marks them out for delivery, saves the out-scan time and opens the register to print.</p>
            </Card>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

// Phone / laptop camera barcode reading (Chrome and Android have a built-in barcode reader).
function CameraScanner({ onCode, onClose }) {
  const video = useRef(null);
  const [msg, setMsg] = useState("Starting the camera…");
  useEffect(() => {
    let stream, timer, stopped = false;
    (async () => {
      if (!("BarcodeDetector" in window)) { setMsg("This browser can't read barcodes with the camera. Use Chrome on Android, or a USB scanner."); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return;
        video.current.srcObject = stream; await video.current.play();
        const det = new window.BarcodeDetector({ formats: ["code_128", "qr_code"] });
        setMsg("Point the camera at the barcode.");
        timer = setInterval(async () => {
          try { const found = await det.detect(video.current); if (found[0]?.rawValue) onCode(found[0].rawValue); } catch { /* keep trying */ }
        }, 350);
      } catch { setMsg("Couldn't open the camera. Allow camera access for this site and try again."); }
    })();
    return () => { stopped = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <div className="relative mt-3 overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline className="aspect-video w-full object-cover" />
      <div className="pointer-events-none absolute inset-x-[15%] top-1/2 h-0.5 -translate-y-1/2 bg-red-500/80" />
      <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-center text-xs font-semibold text-white">{msg}</p>
      <button type="button" onClick={onClose} aria-label="Close camera" className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button>
    </div>
  );
}
