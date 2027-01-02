import React, { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import InvoiceDoc from "@/components/biz/InvoiceDoc";

// Printing an invoice on A4.
// A copy of the invoice sits directly under <body>, out of sight on screen. Just before the
// browser prints, we measure it:
//  - fits on one page: prints on one page, filling it (footer at the bottom);
//  - a little too long: shrinks (down to 80%) so it still fits on one page;
//  - much too long: prints at normal size over 2+ pages, rows never split, table heading repeats.
const MM = 96 / 25.4;             // CSS px per mm
const DOC_W = 210 * MM;           // the invoice is designed 210 mm wide
const PAGE_W = 198 * MM;          // A4 width inside 6 mm margins
const PAGE_H = 285 * MM * 0.98;   // A4 height inside 6 mm margins, less a little for rounding
const BASE = PAGE_W / DOC_W;      // scale that makes 210 mm fit the printable width
const MIN_FIT = 0.8;              // never shrink more than this to force one page

export function fitInvoice(root) {
  const doc = root?.querySelector(".invoice-doc");
  if (!doc) return;
  root.style.removeProperty("--pz");
  root.style.removeProperty("--pmin");
  root.classList.remove("multi");
  doc.style.minHeight = "0";                      // measure without the on-screen A4 stretch
  const natural = doc.scrollHeight;               // height at 210 mm wide
  doc.style.minHeight = "";
  const fit = Math.min(1, PAGE_H / (natural * BASE));
  if (fit >= MIN_FIT) {
    const z = BASE * fit;
    root.style.setProperty("--pz", String(z));
    root.style.setProperty("--pmin", `${Math.floor(PAGE_H / z)}px`); // fill the page, never spill
  } else {
    root.style.setProperty("--pz", String(BASE));
    root.classList.add("multi");
  }
}

export function useInvoicePrint() {
  const ref = useRef(null);
  const print = useCallback(() => { fitInvoice(ref.current); requestAnimationFrame(() => window.print()); }, []);
  useEffect(() => {
    const before = () => fitInvoice(ref.current);   // Ctrl+P and the browser menu too
    window.addEventListener("beforeprint", before);
    return () => window.removeEventListener("beforeprint", before);
  }, []);
  return { ref, print };
}

export default function InvoicePrint({ bill, biz, printRef }) {
  return createPortal(
    <div ref={printRef} className="invoice-print-root" aria-hidden="true">
      <InvoiceDoc bill={bill} biz={biz} />
      <style>{`
        .invoice-print-root { position: fixed; left: -10000px; top: 0; width: 210mm; visibility: hidden; pointer-events: none; }
        .invoice-print-root .invoice-doc { width: 210mm; max-width: none; box-shadow: none; }
        @media print {
          @page { size: A4; margin: 6mm; }
          html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body > *:not(.invoice-print-root) { display: none !important; }
          .invoice-print-root { position: static; left: auto; visibility: visible; width: 210mm; zoom: var(--pz, ${BASE.toFixed(4)}); }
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
