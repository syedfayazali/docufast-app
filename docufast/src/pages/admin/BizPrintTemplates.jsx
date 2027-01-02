import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/AdminLayout";
import { Card, Tabs } from "@/components/admin/ui";
import { Printer, Save, Trash2, Plus, X, ImagePlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { getBusiness, todayISO, fmtDate } from "@/lib/biz";
import { barcodeSvgString } from "@/lib/code128";

/**
 * Print templates: envelope (A4 landscape, printed and stuck on the packet), delivery labels with a
 * barcode (4 or 8 on one A4 sheet, cut and stick) and the letterhead (print on plain paper with the letterhead,
 * or only the matter on pre-printed letterhead paper). Fill the fields, see it live, print. Save a
 * filled form as a template to reuse it next time.
 */
const NAVY = "#0B2A5B", GOLD = "#F5A623", RED = "#B0142B";
const inp = "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm";
const area = "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm";
const lbl = "flex flex-col gap-1 text-xs font-bold text-navy";

/* ---------------------------- shared bits ---------------------------- */
function Logo({ h = 52 }) {
  return (
    <span className="relative inline-block pr-3">
      <img src="/brand/docufast-logo.webp" alt="DocuFast India" className="block" style={{ height: h }} />
      <sup className="absolute right-0.5 font-bold" style={{ color: NAVY, top: h * 0.1, fontSize: Math.max(8, h * 0.2) }}>™</sup>
    </span>
  );
}
// "[ ] 1st Year (A)   [x] 2nd Year (B)" → tick boxes; "" → a line to write on.
function Fill({ v, line = "________________" }) {
  const s = String(v ?? "");
  if (!s.trim()) return <span className="text-[#9AA5BD]">{line}</span>;
  const parts = s.split(/(\[[ xX]\])/);
  return <>{parts.map((p, i) => /^\[[ xX]\]$/.test(p) ? <span key={i} className="mx-0.5 inline-flex h-[11px] w-[11px] items-center justify-center border border-[#0F1B3D] align-[-1px] text-[9px] font-bold leading-none">{/x/i.test(p) ? "✓" : ""}</span> : <span key={i}>{p}</span>)}</>;
}
const readImage = (file, max = 320) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/png")); }; im.onerror = rej; im.src = r.result; };
  r.onerror = rej; r.readAsDataURL(file);
});
// Prints only `children`, on its own page size.
function PrintRoot({ page, children }) {
  return createPortal(
    <div className="tpl-print-root" aria-hidden="true">
      {children}
      <style>{`
        .tpl-print-root { display: none; }
        @media print {
          @page { size: ${page}; margin: 0; }
          html, body { height: auto !important; background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body > *:not(.tpl-print-root) { display: none !important; }
          .tpl-print-root { display: block; }
        }
      `}</style>
    </div>, document.body);
}
function Preview({ zoom, children }) {
  return <div className="overflow-auto rounded-xl border border-border bg-[#E9EDF4] p-3"><div style={{ zoom }} className="mx-auto w-fit bg-white shadow-card">{children}</div></div>;
}

// Saved templates of one kind: pick to load, save the current form, delete.
function TemplateBar({ kind, data, onLoad, suggest }) {
  const [list, setList] = useState([]);
  const [name, setName] = useState("");
  const load = () => supabase.from("biz_print_templates").select("id,name,data").eq("kind", kind).order("name").then(({ data: d }) => setList(d || []));
  useEffect(() => { load(); }, [kind]);
  const save = async () => {
    const n = (name || suggest || "").trim();
    if (!n) return dfAlert("Give the template a name.");
    const same = list.find((t) => t.name.toLowerCase() === n.toLowerCase());
    if (same && !(await dfConfirm(`Replace the saved template “${n}”?`))) return;
    const { error } = same ? await supabase.from("biz_print_templates").update({ data }).eq("id", same.id) : await supabase.from("biz_print_templates").insert({ kind, name: n, data });
    if (error) return dfAlert(error.message);
    setName(""); load();
  };
  const del = async (t) => {
    if (!(await dfConfirm(`Delete the template “${t.name}”?`))) return;
    const { error } = await supabase.from("biz_print_templates").delete().eq("id", t.id);
    if (error) return dfAlert(error.message);
    load();
  };
  return (
    <Card title="Saved templates" subtitle="Tap one to fill the form. Change what's different, print.">
      {list.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{list.map((t) => (
        <span key={t.id} className="inline-flex overflow-hidden rounded-xl border border-border bg-white">
          <button type="button" onClick={() => onLoad(t.data)} className="px-3 py-1.5 text-sm font-bold text-navy hover:bg-secondary/60">{t.name}</button>
          <button type="button" aria-label={`Delete ${t.name}`} onClick={() => del(t)} className="flex w-8 items-center justify-center border-l border-border text-muted-foreground hover:bg-red-50 hover:text-red-700"><X className="h-3.5 w-3.5" /></button>
        </span>
      ))}</div>}
      <div className="flex gap-2"><input className={inp} value={name} onChange={(e) => setName(e.target.value)} placeholder={suggest ? `Name, e.g. ${suggest}` : "Template name"} /><button type="button" onClick={save} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-navy px-3 text-sm font-bold text-white"><Save className="h-4 w-4" /> Save</button></div>
    </Card>
  );
}

/* ================================ ENVELOPE ================================ */
// Envelope types. The question-paper one keeps the confidential exam layout; the others are for
// everything else. Picking a type sets the box rows, stamp and notes; the To address stays.
const EXAM = {
  type: "exam", stamp: true, stampTitle: "CONFIDENTIAL", stampSub: "EXAMINATION MATERIAL", detailsTitle: "DISPATCH DETAILS",
  details: [["Examination", "Mid Term-II Examination"], ["Paper / Code", "[ ] 1st Year   [ ] 2nd Year"], ["Date of Exam", ""], ["Contents", "[ ] Question Papers   [ ] OMR Sheets"], ["No. of Copies", "QP: ______   OMR: ______"], ["Dispatch Date / Time", ""], ["Packet No.", "______ of ______"], ["Received by (Name)", ""], ["Signature & Date", ""]],
  boxes: true, warning: "TO BE OPENED ONLY BY THE PRINCIPAL / EXAM IN-CHARGE ON THE DAY OF EXAMINATION  •  DO NOT OPEN IF SEAL IS BROKEN",
};
export const ENVELOPE_TYPES = {
  exam: { label: "Question papers (confidential)", ...EXAM },
  documents: { label: "Documents / parcel", type: "documents", stamp: false, stampTitle: "IMPORTANT", stampSub: "DOCUMENTS ENCLOSED", detailsTitle: "PARCEL DETAILS",
    details: [["Bill / Ref. No.", ""], ["Contents", ""], ["No. of Items", ""], ["Dispatch Date", ""], ["Received by (Name)", ""], ["Signature & Date", ""]], boxes: false, warning: "" },
  address: { label: "Address only", type: "address", stamp: false, stampTitle: "", stampSub: "", detailsTitle: "", details: [], boxes: false, warning: "" },
};
export const ENVELOPE_DEFAULT = {
  type: "exam", stamp: true, stampTitle: "CONFIDENTIAL", stampSub: "EXAMINATION MATERIAL",
  toLine: "The Principal,", toName: "ARK JUNIOR COLLEGE", toLogo: "",
  address: "Peerla Bai, Sirajul uloom Trust,\nNear New Bus Stand,\nMahabubnagar, Telangana", pin: "509001", phone: "",
  detailsTitle: "DISPATCH DETAILS",
  details: [["Examination", "Mid Term-II Examination"], ["Paper / Code", "[ ] 1st Year   [ ] 2nd Year"], ["Date of Exam", ""], ["Contents", "[ ] Question Papers   [ ] OMR Sheets"], ["No. of Copies", "QP: ______   OMR: ______"], ["Dispatch Date / Time", ""], ["Packet No.", "______ of ______"], ["Received by (Name)", ""], ["Signature & Date", ""]],
  boxes: true, warning: "TO BE OPENED ONLY BY THE PRINCIPAL / EXAM IN-CHARGE ON THE DAY OF EXAMINATION  •  DO NOT OPEN IF SEAL IS BROKEN",
};
export function EnvelopeSheet({ d, biz }) {
  const stripe = { height: "7mm", background: `repeating-linear-gradient(-45deg, ${NAVY} 0 9mm, #fff 9mm 11mm, ${GOLD} 11mm 20mm, #fff 20mm 22mm)` };
  return (
    <div style={{ width: "297mm", height: "210mm", fontFamily: "Arial, Helvetica, sans-serif", color: "#0F1B3D" }} className="relative flex flex-col overflow-hidden bg-white">
      <div style={stripe} />
      <div className="flex flex-1 flex-col px-[9mm] pt-[5mm]">
        <div className="flex items-start justify-between">
          <div className="border-l-[3px] pl-3" style={{ borderColor: GOLD }}>
            <div className="mb-1 text-[8.5pt] font-bold tracking-[0.2em]" style={{ color: NAVY }}>FROM / DISPATCHED BY</div>
            <Logo h={58} />
            <div className="mt-1 text-[9.5pt] leading-snug">Prop. {biz.proprietor || "Syed Fayaz Ali"}, Mahabubnagar, Telangana<br />www.{String(biz.website || "docufastindia.com").replace(/^https?:\/\/(www\.)?/, "")}  |  {biz.email}<br />Mobile: {biz.phone}</div>
          </div>
          {d.stamp && (
            <div className="mt-[4mm] -rotate-[4deg] rounded-[6px] border-[3px] px-5 py-1 text-center" style={{ borderColor: RED, color: RED }}>
              <div className="text-[26pt] font-extrabold leading-none tracking-[0.18em]">{d.stampTitle}</div>
              {d.stampSub && <div className="mt-0.5 text-[7.5pt] font-bold tracking-[0.3em]">{d.stampSub}</div>}
            </div>
          )}
          <div className="flex h-[26mm] w-[24mm] items-center justify-center border border-dashed border-[#9AA5BD] text-[7pt] text-[#9AA5BD]">Postage / Seal</div>
        </div>
        <div className="mt-[6mm] flex flex-1 gap-[7mm]">
          {d.details.length > 0 && <div className="flex w-[43%] flex-col overflow-hidden rounded-[5px] border border-[#0B2A5B]">
            <div className="px-3 py-1.5 text-[10pt] font-bold tracking-[0.12em] text-white" style={{ background: NAVY }}>{d.detailsTitle}</div>
            <table className="h-full w-full flex-1 border-collapse text-[9pt]"><tbody>
              {d.details.map(([k, v], i) => (
                <tr key={i} className="border-b border-[#C9D2E3] last:border-0"><td className="w-[38%] px-3 py-[2.1mm] font-bold" style={{ color: NAVY }}>{k}</td><td className="px-2 py-[2.1mm] font-semibold"><Fill v={v} line="" /></td></tr>
              ))}
            </tbody></table>
          </div>}
          <div className={d.details.length ? "flex-1" : "mx-auto w-[200mm]"}>
          <div className="flex h-full flex-col justify-center rounded-[6px] border-2 border-[#0F1B3D] px-[7mm] py-[5mm]">
            <div className="text-[10pt] font-bold tracking-[0.15em]" style={{ color: NAVY }}>TO,</div>
            {d.toLine && <div className="mt-1 text-[14pt] font-bold">{d.toLine}</div>}
            <div className="mt-2 flex items-center gap-3">
              {d.toLogo && <img src={d.toLogo} alt="" style={{ height: "17mm" }} />}
              <div className="text-[22pt] font-extrabold leading-tight" style={{ color: NAVY }}>{d.toName}</div>
            </div>
            <div className="mt-3 whitespace-pre-line text-[13pt] leading-relaxed">{d.address}</div>
            {d.pin && <div className="mt-1 text-[13pt] font-bold tracking-wide">PIN: {d.pin}</div>}
            <div className="mt-3 text-[10.5pt]">Phone: <Fill v={d.phone} line="______________________" /></div>
          </div>
          </div>
        </div>
        {d.boxes && (
          <div className="mt-[4mm] grid grid-cols-3 gap-[5mm] text-[8.5pt]">
            {[["Packed & Sealed by", "Name / Sign / Date"], ["Handed over by", "Name / Sign / Time"], ["Seal intact on receipt?  [ ] Yes  [ ] No", "Receiver's initials"]].map(([a, b]) => (
              <div key={a} className="h-[13mm] rounded-[4px] border border-[#0B2A5B] px-2 py-1"><b style={{ color: NAVY }}><Fill v={a} /></b><div className="text-[7pt] text-[#6B7896]">{b}</div></div>
            ))}
          </div>
        )}
        <div className="mb-[3mm] mt-[3mm] flex items-stretch gap-[5mm]">
          {d.warning ? <div className="flex flex-1 items-center justify-center rounded-[4px] border-2 px-3 py-1.5 text-center text-[9pt] font-bold tracking-wide" style={{ borderColor: RED, color: RED }}>{d.warning}</div> : <div className="flex-1" />}
          {d.stamp && <div className="flex w-[34mm] items-center justify-center rounded-[4px] border border-dashed text-[7pt]" style={{ borderColor: RED, color: RED }}>Sign across seal</div>}
        </div>
      </div>
      <div style={stripe} />
    </div>
  );
}
export function EnvelopeTool({ biz, initial }) {
  const [d, setD] = useState(initial || ENVELOPE_DEFAULT);
  const set = (k) => (e) => setD({ ...d, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const setRow = (i, j, v) => setD({ ...d, details: d.details.map((r, x) => (x === i ? (j ? [r[0], v] : [v, r[1]]) : r)) });
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-3">
        <TemplateBar kind="envelope" data={d} onLoad={(x) => setD({ ...ENVELOPE_DEFAULT, ...x })} suggest={d.toName} />
        <Card title="Envelope type">
          <Tabs value={d.type || "exam"} onChange={(t) => { const { label: _l, ...x } = ENVELOPE_TYPES[t]; setD({ ...d, ...x }); }} items={Object.entries(ENVELOPE_TYPES).map(([k, v]) => [k, v.label])} />
        </Card>
        <Card title="To">
          <div className="grid gap-2">
            <label className={lbl}>First line<input className={inp} value={d.toLine} onChange={set("toLine")} placeholder="The Principal," /></label>
            <label className={lbl}>Name / organisation<input className={inp} value={d.toName} onChange={set("toName")} /></label>
            <label className={lbl}>Address (one line each)<textarea rows={3} className={area} value={d.address} onChange={set("address")} /></label>
            <div className="grid grid-cols-2 gap-2"><label className={lbl}>PIN<input className={inp} value={d.pin} onChange={set("pin")} /></label><label className={lbl}>Phone (blank = line to write)<input className={inp} value={d.phone} onChange={set("phone")} /></label></div>
            <div className="flex items-center gap-2 text-xs font-bold text-navy">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3"><ImagePlus className="h-4 w-4" /> {d.toLogo ? "Change logo" : "Add their logo"}<input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setD({ ...d, toLogo: await readImage(f) }); }} /></label>
              {d.toLogo && <button type="button" onClick={() => setD({ ...d, toLogo: "" })} className="h-9 rounded-lg border border-border px-3 text-red-700">Remove logo</button>}
            </div>
          </div>
        </Card>
        {d.type !== "address" && <Card title="Details box" subtitle="Leave a value blank for a line to write on. Type [ ] for a tick box, [x] for a ticked one.">
          <div className="space-y-1.5">
            <input className={inp + " font-bold"} value={d.detailsTitle} onChange={set("detailsTitle")} aria-label="Box heading" />
            {d.details.map(([k, v], i) => (
              <div key={i} className="flex gap-1.5">
                <input className={inp + " w-[40%]"} value={k} onChange={(e) => setRow(i, 0, e.target.value)} aria-label="Label" />
                <input className={inp} value={v} onChange={(e) => setRow(i, 1, e.target.value)} aria-label="Value" placeholder="(line to write)" />
                <button type="button" aria-label="Remove row" onClick={() => setD({ ...d, details: d.details.filter((_, x) => x !== i) })} className="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            {d.details.length < 11 && <button type="button" onClick={() => setD({ ...d, details: [...d.details, ["", ""]] })} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700"><Plus className="h-3.5 w-3.5" /> Add a row</button>}
          </div>
        </Card>}
        <Card title="Stamp and notes">
          <div className="grid gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-navy"><input type="checkbox" checked={d.stamp} onChange={set("stamp")} className="h-4 w-4" /> Red stamp (e.g. CONFIDENTIAL)</label>
            {d.stamp && <div className="grid grid-cols-2 gap-2"><input className={inp} value={d.stampTitle} onChange={set("stampTitle")} aria-label="Stamp" /><input className={inp} value={d.stampSub} onChange={set("stampSub")} aria-label="Stamp small line" /></div>}
            <label className="flex items-center gap-2 text-sm font-semibold text-navy"><input type="checkbox" checked={d.boxes} onChange={set("boxes")} className="h-4 w-4" /> Packed / handed over / seal boxes</label>
            <label className={lbl}>Red warning line (blank = none)<textarea rows={2} className={area} value={d.warning} onChange={set("warning")} /></label>
          </div>
        </Card>
      </div>
      <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Printer className="h-4 w-4" /> Print envelope (A4 landscape)</button>
        <Preview zoom={0.62}><EnvelopeSheet d={d} biz={biz} /></Preview>
      </div>
      <PrintRoot page="A4 landscape"><EnvelopeSheet d={d} biz={biz} /></PrintRoot>
    </div>
  );
}

/* ============================ DELIVERY LABELS ============================ */
// Delivery labels for doorstep bills: barcode of the docket number (or the bill number before a
// register is made), the customer's address, bill number and the amount to collect. 4 or 8 on one
// A4 sheet; "skip" leaves used labels empty on a part-used sheet.
const LABEL_BILL_COLS = "id,invoice_number,date,customer_name,customer_company,customer_phone,customer_address,total_amount,advance_payment,status,delivery_status,docket_no,delivery_register_id";
const LSIZES = { L4s: [2, 2, "4 per sheet · large, with signature boxes", true], L4: [2, 2, "4 per sheet · large, no signature boxes"], L8: [2, 4, "8 per sheet · medium"] };
const dueOf = (b) => (b.status === "paid" ? 0 : Math.max(0, Number(b.total_amount) - Number(b.advance_payment || 0)));
function Barcode({ value, h }) {
  return <div style={{ height: h }} className="w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: barcodeSvgString(value) }} />;
}
function DeliveryLabel({ b, biz, big, proof }) {
  const code = b.docket_no || b.invoice_number;
  const due = dueOf(b);
  return (
    <div className="flex h-full flex-col overflow-hidden border border-dashed border-[#9AA5BD] px-[4mm] py-[3mm]" style={{ fontFamily: "Arial, Helvetica, sans-serif", color: "#0F1B3D" }}>
      <div className="flex items-center justify-between border-b-2 pb-[1.5mm]" style={{ borderColor: NAVY }}>
        <Logo h={big ? 30 : 20} />
        <div className="text-right"><div className={`font-extrabold tracking-[0.2em] ${big ? "text-[11pt]" : "text-[8pt]"}`} style={{ color: NAVY }}>DOORSTEP DELIVERY</div><div className={big ? "text-[8pt]" : "text-[6.5pt]"}>Bill {b.invoice_number} · {fmtDate(b.date)}</div></div>
      </div>
      <div className="mt-[2mm] px-[3mm]"><Barcode value={code} h={big ? "15mm" : "9mm"} /><div className={`text-center font-mono font-bold tracking-wider ${big ? "text-[10pt]" : "text-[7.5pt]"}`}>{code}</div></div>
      <div className={`mt-[2mm] flex-1 rounded-[3px] border border-[#0F1B3D] ${big ? "px-[3mm] py-[2mm]" : "px-[2mm] py-[1mm]"}`}>
        <div className={`font-bold tracking-[0.15em] ${big ? "text-[7.5pt]" : "text-[6pt]"}`} style={{ color: NAVY }}>DELIVER TO</div>
        <div className={`font-extrabold leading-tight ${big ? "mt-1 text-[18pt]" : "text-[10pt]"}`}>{b.customer_company || b.customer_name || "Customer"}</div>
        {b.customer_phone && <div className={`font-bold ${big ? "mt-1 text-[14pt]" : "text-[8pt]"}`}>☎ {b.customer_phone}</div>}
        <div className={`leading-snug ${big ? "mt-2 text-[13pt]" : "text-[7.5pt]"}`} style={{ display: "-webkit-box", WebkitLineClamp: big ? 5 : 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{b.customer_address || "________________________________"}</div>
      </div>
      <div className={`mt-[2mm] flex items-stretch gap-[2mm] ${big ? "text-[9pt]" : "text-[7pt]"}`}>
        <div className="flex-1 rounded-[3px] border border-[#0F1B3D] px-[2mm] py-[1mm]">Pieces: ______</div>
        <div className="flex-1 rounded-[3px] px-[2mm] py-[1mm] text-center font-extrabold text-white" style={{ background: due > 0 ? RED : "#2E7D52" }}>{due > 0 ? `COLLECT ₹${due.toLocaleString("en-IN")}` : "PREPAID · PAID"}</div>
      </div>
      {big && proof && (
        <div className="mt-[2mm] grid grid-cols-3 gap-[2mm] text-[7.5pt]">
          {["Received by (name)", "Signature", "Date & time"].map((x) => <div key={x} className="h-[13mm] rounded-[3px] border border-[#0F1B3D] px-[1.5mm] py-[0.5mm] font-bold" style={{ color: NAVY }}>{x}</div>)}
        </div>
      )}
      <div className={`mt-[1.5mm] leading-snug text-[#55627F] ${big ? "text-[7.5pt]" : "text-[6pt]"}`}><b style={{ color: NAVY }}>From:</b> {biz.name || "DocuFast India"}, {biz.address} · {biz.phone}</div>
      <div className={`mt-[0.5mm] font-bold ${big ? "text-[8pt]" : "text-[6.5pt]"}`} style={{ color: NAVY }}>Track: app.docufastindia.com/track · Bill {b.invoice_number} + last 4 digits of your mobile</div>
    </div>
  );
}
export function DeliveryLabelSheets({ bills, biz, size = "L4s", skip = 0 }) {
  const [cols, rows, , proof] = LSIZES[size] || LSIZES.L4s;
  const per = cols * rows;
  const slots = [...Array.from({ length: Math.min(Number(skip) || 0, per - 1) }, () => null), ...bills];
  const pages = [];
  for (let i = 0; i < Math.max(1, slots.length); i += per) pages.push(slots.slice(i, i + per));
  return (
    <>{pages.map((pg, pi) => (
      <div key={pi} style={{ width: "210mm", height: "297mm", breakAfter: "page" }} className="bg-white">
        <div className="grid h-full" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
          {Array.from({ length: per }, (_, i) => pg[i]).map((b, i) => <div key={i} className="overflow-hidden">{b ? <DeliveryLabel b={b} biz={biz} big={cols * rows === 4} proof={!!proof} /> : <div className="h-full border border-dashed border-[#E3E8F2]" />}</div>)}
        </div>
      </div>
    ))}</>
  );
}
export function DeliveryLabelsTool({ biz, preBills }) {
  const [params] = useSearchParams();
  const [bills, setBills] = useState(preBills || null);
  const [sel, setSel] = useState(preBills ? preBills.map((b) => b.id) : []);
  const [size, setSize] = useState("L4s");
  const [skip, setSkip] = useState(0);
  useEffect(() => {
    if (preBills) return;
    const reg = params.get("register");
    supabase.from("biz_invoices").select(LABEL_BILL_COLS).in("delivery_status", ["pending", "out", "returned"]).neq("status", "cancelled").order("date", { ascending: false }).then(({ data }) => {
      setBills(data || []);
      setSel((data || []).filter((b) => (reg ? b.delivery_register_id === reg : b.delivery_status !== "out")).map((b) => b.id));
    });
  }, []);
  const picked = (bills || []).filter((b) => sel.includes(b.id));
  const per = (LSIZES[size] || LSIZES.L4s).slice(0, 2).reduce((a, c) => a * c);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-3">
        <Card title="Delivery labels" subtitle="For bills with doorstep delivery. The barcode is the docket number (or the bill number until the delivery register gives it one).">
          <div className="grid grid-cols-2 gap-2">
            <label className={lbl}>Size<select className={inp} value={size} onChange={(e) => setSize(e.target.value)}>{Object.entries(LSIZES).map(([k, g]) => <option key={k} value={k}>{g[2]}</option>)}</select></label>
            <label className={lbl}>Skip used labels on the sheet<input className={inp} inputMode="numeric" value={skip} onChange={(e) => setSkip(e.target.value.replace(/\D/g, ""))} /></label>
          </div>
        </Card>
        <Card flush title={`Bills (${picked.length} ticked · ${Math.max(1, Math.ceil((picked.length + (Number(skip) || 0)) / per))} sheet${Math.ceil((picked.length + (Number(skip) || 0)) / per) > 1 ? "s" : ""})`}>
          {bills === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : bills.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No doorstep-delivery bills waiting. Bills saved with “Doorstep delivery” show here.</p> : (
            <ul className="max-h-[520px] divide-y divide-border overflow-y-auto">
              {bills.map((b) => (
                <li key={b.id}><label className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm ${sel.includes(b.id) ? "bg-[#FFF6DE]" : ""}`}>
                  <input type="checkbox" checked={sel.includes(b.id)} onChange={() => setSel((xs) => (xs.includes(b.id) ? xs.filter((x) => x !== b.id) : [...xs, b.id]))} className="h-4 w-4" />
                  <span className="w-20 font-bold text-blue-700">{b.invoice_number}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-navy">{b.customer_company || b.customer_name}</span>
                  <span className="text-xs text-muted-foreground">{b.docket_no || "no docket yet"}</span>
                </label></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        <button type="button" disabled={!picked.length} onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-50"><Printer className="h-4 w-4" /> Print {picked.length} label{picked.length === 1 ? "" : "s"} (A4)</button>
        <Preview zoom={0.55}><DeliveryLabelSheets bills={picked} biz={biz} size={size} skip={skip} /></Preview>
      </div>
      <PrintRoot page="A4 portrait"><DeliveryLabelSheets bills={picked} biz={biz} size={size} skip={skip} /></PrintRoot>
    </div>
  );
}

/* ================================ LETTERHEAD ================================ */
export const LETTER_DEFAULT = {
  mode: "plain", top: 45, bottom: 48, refNo: "DFI/2027/001", date: todayISO(),
  to: "To,\nThe Principal,\nARK Junior College,\nMahabubnagar.", subject: "", body: "Respected Sir/Madam,\n\n",
  closing: "Yours faithfully,", signName: "Syed Fayaz Ali", signRole: "Proprietor, DocuFast India", stamp: true,
};
export function LetterSheet({ d, blank = false }) {
  const letterhead = d.mode === "plain" || blank;
  return (
    <div style={{ width: "210mm", height: "297mm", fontFamily: "Arial, Helvetica, sans-serif", color: "#0F1B3D" }} className="relative bg-white">
      {letterhead && <img src="/brand/docufast-letterhead.jpg" alt="" className="absolute inset-0 h-full w-full" />}
      {!blank && (
        <div className="absolute left-[20mm] right-[22mm] flex flex-col text-[11pt] leading-relaxed" style={{ top: `${d.top}mm`, bottom: `${d.bottom}mm` }}>
          <div className="flex justify-between text-[10.5pt]"><span>{d.refNo && <>Ref. No.: <b>{d.refNo}</b></>}</span><span>{d.date && <>Date: <b>{fmtDate(d.date)}</b></>}</span></div>
          {d.to && <div className="mt-[6mm] whitespace-pre-line">{d.to}</div>}
          {d.subject && <div className="mt-[5mm]"><b>Sub: </b><b className="underline">{d.subject}</b></div>}
          <div className="mt-[5mm] flex-1 whitespace-pre-line text-justify">{d.body}</div>
          <div className="mt-[4mm] flex items-end justify-between">
            <div>{d.closing}<div className="relative h-[24mm]">{d.stamp && <img src="/brand/docufast-stamp.webp" alt="" className="absolute left-0 top-[1mm] h-[22mm]" style={{ mixBlendMode: "multiply" }} />}</div><b>{d.signName}</b><div className="text-[10pt] text-[#3B4A6B]">{d.signRole}</div></div>
          </div>
        </div>
      )}
    </div>
  );
}
export function LetterheadTool({ biz, initial }) {
  const [d, setD] = useState(initial || LETTER_DEFAULT);
  const [blank, setBlank] = useState(false);
  const set = (k) => (e) => setD({ ...d, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const print = (b) => { setBlank(b); setTimeout(() => { window.print(); setBlank(false); }, 50); };
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-3">
        <TemplateBar kind="letter" data={d} onLoad={(x) => setD({ ...LETTER_DEFAULT, ...x, date: todayISO() })} suggest={d.subject || "Cover letter"} />
        <Card title="Paper">
          <Tabs value={d.mode} onChange={(m) => setD({ ...d, mode: m })} items={[["plain", "Plain paper · print letterhead too"], ["preprinted", "Pre-printed letterhead · matter only"]]} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className={lbl}>Matter starts from top (mm)<input className={inp} inputMode="numeric" value={d.top} onChange={set("top")} /></label>
            <label className={lbl}>Space at bottom (mm)<input className={inp} inputMode="numeric" value={d.bottom} onChange={set("bottom")} /></label>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">On pre-printed paper only the letter is printed, inside the space between the printed header and footer. If it sits too high or low, change these numbers.</p>
        </Card>
        <Card title="Letter">
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-2"><label className={lbl}>Ref. No.<input className={inp} value={d.refNo} onChange={set("refNo")} /></label><label className={lbl}>Date<input type="date" className={inp} value={d.date} onChange={set("date")} /></label></div>
            <label className={lbl}>To<textarea rows={4} className={area} value={d.to} onChange={set("to")} /></label>
            <label className={lbl}>Subject<input className={inp} value={d.subject} onChange={set("subject")} placeholder="Dispatch of Mid Term-II question papers" /></label>
            <label className={lbl}>Matter<textarea rows={10} className={area} value={d.body} onChange={set("body")} /></label>
            <div className="grid grid-cols-2 gap-2"><label className={lbl}>Closing<input className={inp} value={d.closing} onChange={set("closing")} /></label><label className={lbl}>Name<input className={inp} value={d.signName} onChange={set("signName")} /></label></div>
            <label className={lbl}>Designation<input className={inp} value={d.signRole} onChange={set("signRole")} /></label>
            <label className="flex items-center gap-2 text-sm font-semibold text-navy"><input type="checkbox" checked={d.stamp} onChange={set("stamp")} className="h-4 w-4" /> DocuFast stamp above the name</label>
          </div>
        </Card>
      </div>
      <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => print(false)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Printer className="h-4 w-4" /> {d.mode === "plain" ? "Print letter" : "Print matter only"}</button>
          <button type="button" onClick={() => print(true)} className="h-11 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy">Print blank letterhead</button>
        </div>
        <Preview zoom={0.6}><div className="relative"><LetterSheet d={d} biz={biz} />{d.mode === "preprinted" && <div className="pointer-events-none absolute inset-0 opacity-25"><LetterSheet d={d} biz={biz} blank /></div>}</div></Preview>
        {d.mode === "preprinted" && <p className="text-xs text-muted-foreground">The faded header and footer show where your pre-printed letterhead is. They are not printed.</p>}
      </div>
      <PrintRoot page="A4 portrait"><LetterSheet d={d} biz={biz} blank={blank} /></PrintRoot>
    </div>
  );
}

/* ================================ PAGE ================================ */
export default function BizPrintTemplates() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "envelope";
  const [biz, setBiz] = useState(null);
  useEffect(() => { getBusiness().then(setBiz); }, []);
  return (
    <AdminLayout title="Envelopes, labels and letterhead" subtitle="Fill in, check the preview, print. Save what you use often as a template." wide>
      <Tabs value={tab} onChange={(t) => setParams(t === "envelope" ? {} : { tab: t }, { replace: true })} className="mb-3" items={[["envelope", "Envelope"], ["labels", "Delivery labels"], ["letter", "Letterhead"]]} />
      {!biz ? <Card><p className="text-sm text-muted-foreground">Loading…</p></Card> : tab === "labels" ? <DeliveryLabelsTool biz={biz} /> : tab === "letter" ? <LetterheadTool biz={biz} /> : <EnvelopeTool biz={biz} />}
    </AdminLayout>
  );
}
