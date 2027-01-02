import React, { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import InvoiceDoc from "@/components/biz/InvoiceDoc";

// Printing an invoice on A4 — it adjusts itself every time, whatever the number of lines.
// A copy of the invoice sits directly under <body>, out of sight on screen. Just before the
// browser prints, we measure it and pick the first of these that fits on one page:
//  1. normal spacing (short bills fill the page, footer at the bottom);
//  2. tighter spacing, step by step (row gaps, section gaps, smaller QR codes and stamp);
//  3. tightest spacing plus a gentle shrink (down to 72%) — the bill is laid out wider first,
//     so after shrinking it still fills the full page width (no empty strip on the right);
//  4. still too long: tight spacing over 2+ pages (never a last page with only the footer),
//     rows never split, table heading repeats.
const MM = 96 / 25.4;             // CSS px per mm
const DOC_W = 210 * MM;           // the invoice is designed 210 mm wide
const PAGE_W = 198 * MM;          // A4 width inside 6 mm margins
const PAGE_H = 285 * MM * 0.98;   // A4 height inside 6 mm margins, less a little for rounding
const BASE = PAGE_W / DOC_W;      // scale that makes 210 mm fit the printable width
const MIN_FIT = 0.72;             // never shrink more than this to force one page
const LEVELS = ["c1", "c2", "c3"];

function reset(root, doc) {
  root.style.removeProperty("--pz");
  root.style.removeProperty("--pmin");
  root.style.removeProperty("--pw");
  root.classList.remove("multi", ...LEVELS);
  doc.style.minHeight = "0";        // measure without the on-screen A4 stretch
}

// Height the bill takes on paper when laid out `w` px wide and zoomed to fill the page width.
function printedHeight(root, doc, w) {
  root.style.setProperty("--pw", `${w}px`);
  return doc.scrollHeight * (PAGE_W / w);
}

export function fitInvoice(root) {
  const doc = root?.querySelector(".invoice-doc");
  if (!doc) return;
  reset(root, doc);

  let level = "", w = DOC_W;
  if (printedHeight(root, doc, DOC_W) > PAGE_H) {
    let fitted = false;
    for (const c of LEVELS) {
      root.classList.remove(...LEVELS);
      root.classList.add(c);
      level = c;
      if (printedHeight(root, doc, DOC_W) <= PAGE_H) { fitted = true; break; }
    }
    if (!fitted) {
      // Widen the layout (then zoom it back to the page width) until it fits.
      const maxW = DOC_W / MIN_FIT;
      if (printedHeight(root, doc, maxW) <= PAGE_H) {
        let lo = DOC_W, hi = maxW;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2;
          if (printedHeight(root, doc, mid) <= PAGE_H) hi = mid; else lo = mid;
        }
        w = hi;
      } else {
        // Too long for one page: flow over pages with tight spacing. Aim for the fewest whole
        // pages, leaving spare room on each for rows that can't split, so the last page is never
        // just the footer. A gentle shrink (down to 85%, width kept full) is allowed for that.
        root.classList.remove(...LEVELS);
        root.classList.add("c3", "multi");
        const h0 = printedHeight(root, doc, DOC_W);
        const pages = Math.ceil(h0 / PAGE_H);
        const target = (pages - 0.15) * PAGE_H;
        let mw = DOC_W;
        const wMax = DOC_W / 0.85;
        if (h0 > target) {
          if (printedHeight(root, doc, wMax) <= target) {
            let lo = DOC_W, hi = wMax;
            for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (printedHeight(root, doc, mid) <= target) hi = mid; else lo = mid; }
            mw = hi;
          } else mw = wMax;   // can't save a page: still shrink a little so the footer stays with the totals
        }
        root.style.setProperty("--pw", `${mw}px`);
        root.style.setProperty("--pz", String(PAGE_W / mw));
        doc.style.minHeight = "";
        return { level: "multi", pages, scale: DOC_W / mw };
      }
    }
  }
  const z = PAGE_W / w;
  root.style.setProperty("--pw", `${w}px`);
  root.style.setProperty("--pz", String(z));
  root.style.setProperty("--pmin", `${Math.floor(PAGE_H / z)}px`); // fill the page, never spill
  doc.style.minHeight = "";
  return { level, scale: z / BASE };
}


// Download the invoice as an A4 PDF, laid out like the printout: one page when it fits (shrunk up
// to 80% if needed), otherwise more pages, cut only between table rows.
export async function downloadInvoice(root, fileName) {
  const doc = root?.querySelector(".invoice-doc");
  if (!doc) return;
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const SCALE = 2;
  const oldMin = doc.style.minHeight; doc.style.minHeight = "0";   // same layout as the copy below
  try { return await makePdf(doc, html2canvas, jsPDF, SCALE, fileName); } finally { doc.style.minHeight = oldMin; }
}

async function makePdf(doc, html2canvas, jsPDF, SCALE, fileName) {
  const canvas = await html2canvas(doc, {
    scale: SCALE, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: Math.ceil(DOC_W),
    onclone: async (d) => {
      const r = d.querySelector(".invoice-print-root");
      if (r) { r.style.position = "static"; r.style.left = "0"; r.style.visibility = "visible"; r.style.zoom = "1"; }
      const x = d.querySelector(".invoice-print-root .invoice-doc");
      if (x) x.style.minHeight = "0";
      // everything in the copy must be visible (the QR codes inherit the copy's hidden state otherwise)
      const st = d.createElement("style"); st.textContent = ".invoice-print-root, .invoice-print-root * { visibility: visible !important; }"; d.head.appendChild(st);
    },
  });
  // html2canvas leaves the QR codes (inline SVG) blank: paint each one onto the picture ourselves
  const box = doc.getBoundingClientRect();
  await Promise.all([...doc.querySelectorAll("svg")].map(async (svg) => {
    const r = svg.getBoundingClientRect(); if (!r.width) return;
    const src = svg.cloneNode(true); src.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(src.outerHTML);
    try { await img.decode(); } catch { return; }
    const g = canvas.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.drawImage(img, (r.left - box.left) * SCALE, (r.top - box.top) * SCALE, r.width * SCALE, r.height * SCALE);
  }));
  // row bottoms (in canvas px), so a page never cuts through a line
  const top = doc.getBoundingClientRect().top;
  const cuts = [...doc.querySelectorAll("tr, section")].map((e) => Math.round((e.getBoundingClientRect().bottom - top) * SCALE)).sort((a, b) => a - b);
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const M = 6, PW = 198, PH = 285;                       // printable area inside 6 mm margins
  const pxPerMm = canvas.width / PW;                     // full width = 198 mm
  const natH = canvas.height / pxPerMm;                  // mm at full width
  const add = (y0, h, first) => {
    const part = document.createElement("canvas"); part.width = canvas.width; part.height = h;
    part.getContext("2d").drawImage(canvas, 0, y0, canvas.width, h, 0, 0, canvas.width, h);
    if (!first) pdf.addPage();
    return part;
  };
  if (natH <= PH / MIN_FIT) {                            // one page, shrunk if needed
    const k = Math.min(1, PH / natH), w = PW * k, h = natH * k;
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", M + (PW - w) / 2, M, w, h);
  } else {
    const pagePx = Math.floor(PH * pxPerMm);
    let y = 0, first = true;
    while (y < canvas.height) {
      let end = Math.min(canvas.height, y + pagePx);
      if (end < canvas.height) { const c = cuts.filter((v) => v > y + pagePx * 0.5 && v <= end).pop(); if (c) end = c; }
      const part = add(y, end - y, first);
      pdf.addImage(part.toDataURL("image/jpeg", 0.92), "JPEG", M, M, PW, (end - y) / pxPerMm);
      y = end; first = false;
    }
  }
  pdf.save(fileName);
}

export function useInvoicePrint() {
  const ref = useRef(null);
  const print = useCallback(() => { fitInvoice(ref.current); requestAnimationFrame(() => window.print()); }, []);
  useEffect(() => {
    const before = () => fitInvoice(ref.current);   // Ctrl+P and the browser menu too
    window.addEventListener("beforeprint", before);
    return () => window.removeEventListener("beforeprint", before);
  }, []);
  const download = useCallback((name) => downloadInvoice(ref.current, name), []);
  return { ref, print, download };
}

// Tighter spacing steps. c1: less air between rows and sections. c2: + smaller logo, QR codes
// and stamp. c3: + the smallest gaps that still read cleanly.
const P = ".invoice-print-root";
const COMPACT = `
  ${P} header { flex-wrap: nowrap !important; }
  ${P}.c1 .inv-body, ${P}.c2 .inv-body, ${P}.c3 .inv-body { padding-top: 20px !important; }
  ${P}.c1 .inv-gap, ${P}.c2 .inv-gap { margin-top: 14px !important; }
  ${P}.c1 .inv-cell { padding-top: 6px !important; padding-bottom: 6px !important; }
  ${P}.c1 .inv-end, ${P}.c2 .inv-end { padding-top: 12px !important; }
  ${P}.c2 .inv-cell { padding-top: 4px !important; padding-bottom: 4px !important; }
  ${P}.c2 .inv-logo, ${P}.c3 .inv-logo { height: 42px !important; }
  ${P}.c2 .inv-qr, ${P}.c3 .inv-qr { width: 64px !important; height: 64px !important; }
  ${P}.c2 .inv-qr2, ${P}.c3 .inv-qr2 { width: 50px !important; height: 50px !important; }
  ${P}.c2 .inv-stamp { height: 84px !important; }
  ${P}.c2 .inv-review, ${P}.c3 .inv-review { margin-top: 8px !important; padding: 6px 12px 6px 6px !important; }
  ${P}.c3 .inv-gap { margin-top: 10px !important; }
  ${P}.c3 .inv-cell { padding-top: 3px !important; padding-bottom: 3px !important; }
  ${P}.c3 .inv-stamp { height: 72px !important; }
  ${P}.c3 .inv-end { padding-top: 8px !important; }
  ${P}.c3 .inv-foot { margin-top: 8px !important; }
`;

export default function InvoicePrint({ bill, biz, printRef }) {
  return createPortal(
    <div ref={printRef} className="invoice-print-root" aria-hidden="true">
      <InvoiceDoc bill={bill} biz={biz} />
      <style>{`
        .invoice-print-root { position: fixed; left: -10000px; top: 0; width: var(--pw, 210mm); visibility: hidden; pointer-events: none; }
        .invoice-print-root .invoice-doc { width: var(--pw, 210mm); max-width: none; box-shadow: none; }
        ${COMPACT}
        @media print {
          @page { size: A4; margin: 6mm; }
          html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body > *:not(.invoice-print-root) { display: none !important; }
          .invoice-print-root { position: static; left: auto; visibility: visible; width: var(--pw, 210mm); zoom: var(--pz, ${BASE.toFixed(4)}); }
          .invoice-print-root .invoice-doc { min-height: var(--pmin, 0) !important; }
          .invoice-print-root.multi .invoice-doc { min-height: 0 !important; }
          .invoice-print-root tr, .invoice-print-root section, .invoice-print-root .avoid-break { break-inside: avoid; page-break-inside: avoid; }
          .invoice-print-root thead { display: table-header-group; }
        }
      `}</style>
    </div>,
    document.body,
  );
}
