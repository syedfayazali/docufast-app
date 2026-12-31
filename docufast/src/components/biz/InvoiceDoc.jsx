import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { rupee2, fmtDate, amountInWords } from "@/lib/biz";

/**
 * The printed bill / quotation (A4), in the new DocuFast design. Without a GSTIN in settings it is an
 * "INVOICE" with no GST lines (DocuFast isn't GST-registered); with one it becomes a "TAX INVOICE"
 * with SAC codes and CGST/SGST. Government fees are always separate, with no GST.
 * Print it with window.print(): the page's print CSS shows only this.
 */
export default function InvoiceDoc({ bill, biz }) {
  const gstOn = !!(biz?.gstin && Number(bill.total_gst) > 0);
  const isQuote = bill.document_type === "quotation";
  const items = bill.items || [];
  // Bills from the old CRM already include government fees and printing/postal in the item prices;
  // there those amounts are only shown as "includes", so the sums on the page add up.
  const included = !!bill.legacy_id;
  const govt = items.reduce((s, it) => s + (Number(it.govt_fee) || 0) * (Number(it.quantity) || 0), 0) || Number(bill.govt_fees) || 0;
  const charges = (Number(bill.printing_charges) || 0) + (Number(bill.postal_charges) || 0);
  const paid = isQuote ? 0 : (bill.status === "paid" ? Number(bill.total_amount) : Number(bill.advance_payment) || 0);
  const due = Math.max(0, Number(bill.total_amount) - paid);
  const upi = biz?.upi_id && due > 0 && !isQuote
    ? `upi://pay?pa=${encodeURIComponent(biz.upi_id)}&pn=${encodeURIComponent(biz.name || "DocuFast India")}&am=${due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(bill.invoice_number)}`
    : null;
  const title = isQuote ? "QUOTATION" : gstOn ? "TAX INVOICE" : "INVOICE";
  const L = "text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#6B7896]";

  return (
    <div className="invoice-doc mx-auto flex w-full max-w-[210mm] flex-col bg-white text-[#0F1B3D] shadow-card print:max-w-none print:shadow-none" style={{ fontFamily: "Inter, system-ui, sans-serif", minHeight: "297mm" }}>
      <div className="flex h-1.5"><span className="flex-[3] bg-[#1A2E5A]" /><span className="flex-1 bg-[#F5B000]" /></div>
      <div className="flex flex-1 flex-col gap-5 px-6 pb-4 pt-6 sm:px-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-2.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E3E8F2] bg-white p-1"><img src="/logo-256.webp" alt="DocuFast" className="h-full w-full rounded-full object-contain" /></span>
              <span className="flex flex-col">
                <span className="text-2xl font-bold leading-none tracking-tight text-[#0B2A5B]" style={{ fontFamily: "Poppins, Inter, sans-serif" }}>DocuFast<sup className="ml-0.5 text-sm text-[#F5A623]">™</sup></span>
                {biz?.tagline && <span className="mt-1 text-[11px] text-[#55627F]">{biz.tagline}</span>}
              </span>
            </span>
            <span className="mt-1 text-[10.5px] text-[#55627F]">{biz?.address}</span>
            <span className="text-[10.5px] text-[#55627F]">{[biz?.gstin && `GSTIN ${biz.gstin}`, biz?.phone, biz?.website].filter(Boolean).join(" · ")}</span>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-[11px] font-bold tracking-[2.5px] text-[#8A6400]">{title}</span>
            <span className="text-xl font-bold" style={{ fontFamily: "Poppins, Inter, sans-serif" }}>{bill.invoice_number}</span>
            {!isQuote && gstOn && <span className="text-[10.5px] text-[#55627F]">Original for recipient</span>}
          </div>
        </header>

        <section className="grid overflow-hidden rounded-xl border border-[#E3E8F2] sm:grid-cols-3">
          <div className="flex flex-col gap-0.5 border-b border-[#E3E8F2] p-3.5 sm:border-b-0 sm:border-r">
            <span className={L}>{isQuote ? "Prepared for" : "Billed to"}</span>
            <span className="mt-0.5 text-[13.5px] font-bold">{bill.customer_name || "Walk-in customer"}</span>
            {bill.customer_phone && <span className="text-[10.5px] text-[#3B4A6B]">+91 {bill.customer_phone}</span>}
            {bill.customer_address && <span className="text-[10.5px] text-[#3B4A6B]">{bill.customer_address}</span>}
            {bill.customer_gst && <span className="text-[10.5px] text-[#3B4A6B]">GSTIN: {bill.customer_gst}</span>}
          </div>
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1 border-b border-[#E3E8F2] p-3.5 text-[10.5px] sm:border-b-0 sm:border-r">
            <dt className="text-[#6B7896]">Date</dt><dd className="font-bold">{fmtDate(bill.date)}</dd>
            {isQuote ? (<><dt className="text-[#6B7896]">Valid for</dt><dd className="font-bold">{bill.quotation_validity || 30} days</dd></>)
              : bill.due_date ? (<><dt className="text-[#6B7896]">Ready by</dt><dd className="font-bold">{fmtDate(bill.due_date)}</dd></>) : null}
            {gstOn && (<><dt className="text-[#6B7896]">Supply</dt><dd className="font-bold">Telangana ({biz.state_code || "36"})</dd></>)}
            <dt className="text-[#6B7896]">Delivery</dt><dd className="font-bold">{bill.delivery_through === "doorstep_delivery" ? "Doorstep" : bill.delivery_through === "courier" ? "Courier" : "Self pickup"}</dd>
          </dl>
          <div className="flex flex-col justify-center gap-1 bg-[#1A2E5A] p-3.5 text-white">
            <span className="text-[9.5px] font-bold tracking-[0.14em] text-[#C7D0E8]">{isQuote ? "ESTIMATE" : due > 0 ? "AMOUNT DUE" : "AMOUNT"}</span>
            <span className="text-2xl font-bold leading-tight" style={{ fontFamily: "Poppins, Inter, sans-serif" }}>{rupee2(isQuote ? bill.total_amount : due > 0 ? due : bill.total_amount)}</span>
            {!isQuote && <span className={`self-start rounded-full px-2 py-0.5 text-[10.5px] font-bold ${due > 0 ? "bg-[#F5B000] text-[#0A1D4D]" : "bg-[#2E9E62]"}`}>{due > 0 ? "DUE" : `PAID${bill.payment_method ? " · " + String(bill.payment_method).replace("_", " ").toUpperCase() : ""}`}</span>}
          </div>
        </section>

        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="text-left text-[9.5px] tracking-wider text-[#6B7896]">
              <th className="border-b-2 border-[#0F1B3D] pb-2 pr-1.5">#</th>
              <th className="border-b-2 border-[#0F1B3D] px-1.5 pb-2">DESCRIPTION</th>
              {gstOn && <th className="border-b-2 border-[#0F1B3D] px-1.5 pb-2">SAC</th>}
              <th className="border-b-2 border-[#0F1B3D] px-1.5 pb-2 text-right">QTY</th>
              <th className="border-b-2 border-[#0F1B3D] px-1.5 pb-2 text-right">RATE</th>
              {gstOn && <th className="border-b-2 border-[#0F1B3D] px-1.5 pb-2 text-right">GST</th>}
              <th className="border-b-2 border-[#0F1B3D] pb-2 pl-1.5 text-right">AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <React.Fragment key={i}>
                <tr>
                  <td className="border-b border-[#E3E8F2] py-2.5 pr-1.5 text-[#6B7896]">{i + 1}</td>
                  <td className="border-b border-[#E3E8F2] px-1.5 py-2.5"><span className="font-semibold">{it.product_name}</span>{it.size_type && <span className="block text-[9.5px] text-[#6B7896]">{it.size_type}</span>}</td>
                  {gstOn && <td className="border-b border-[#E3E8F2] px-1.5 py-2.5 text-[#6B7896]">{it.hsn_code || "—"}</td>}
                  <td className="border-b border-[#E3E8F2] px-1.5 py-2.5 text-right">{it.quantity}</td>
                  <td className="border-b border-[#E3E8F2] px-1.5 py-2.5 text-right">{Number(it.unit_price).toFixed(2)}</td>
                  {gstOn && <td className="border-b border-[#E3E8F2] px-1.5 py-2.5 text-right text-[#6B7896]">{it.gst_rate ? `${it.gst_rate}%` : "—"}</td>}
                  <td className="border-b border-[#E3E8F2] py-2.5 pl-1.5 text-right font-semibold">{(Number(it.quantity) * Number(it.unit_price)).toFixed(2)}</td>
                </tr>
                {Number(it.govt_fee) > 0 && (
                  <tr>
                    <td className="border-b border-[#E3E8F2] py-2 pr-1.5" />
                    <td className="border-b border-[#E3E8F2] px-1.5 py-2 text-[#3B4A6B]">Government fee: {it.product_name}<span className="block text-[9.5px] text-[#6B7896]">Paid to the department · no GST</span></td>
                    {gstOn && <td className="border-b border-[#E3E8F2]" />}
                    <td className="border-b border-[#E3E8F2] px-1.5 py-2 text-right">{it.quantity}</td>
                    <td className="border-b border-[#E3E8F2] px-1.5 py-2 text-right">{Number(it.govt_fee).toFixed(2)}</td>
                    {gstOn && <td className="border-b border-[#E3E8F2] px-1.5 py-2 text-right text-[#6B7896]">—</td>}
                    <td className="border-b border-[#E3E8F2] py-2 pl-1.5 text-right font-semibold">{(Number(it.quantity) * Number(it.govt_fee)).toFixed(2)}</td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>

        <section className="flex flex-wrap items-start gap-6">
          <div className="flex min-w-[240px] flex-1 flex-col gap-3">
            <div className="flex flex-col gap-1"><span className={L}>Amount in words</span><span className="text-[11.5px] font-semibold">{amountInWords(bill.total_amount)}</span></div>
            {gstOn && (
              <table className="w-full text-[10px]">
                <thead><tr className="text-right text-[#6B7896]"><th className="pb-1 text-left">GST summary</th><th className="pb-1">Taxable</th><th className="pb-1">CGST</th><th className="pb-1">SGST</th></tr></thead>
                <tbody><tr className="border-t border-[#E3E8F2] text-right"><td className="py-1.5 text-left">All</td><td>{Number(bill.subtotal).toFixed(2)}</td><td>{(bill.total_gst / 2).toFixed(2)}</td><td>{(bill.total_gst / 2).toFixed(2)}</td></tr></tbody>
              </table>
            )}
            {(upi || bill.notes) && (
              <div className="flex items-center gap-3 rounded-xl bg-[#F6F8FC] p-3">
                {upi && <QRCodeSVG value={upi} size={72} level="M" className="shrink-0 rounded bg-white p-1" />}
                <div className="flex flex-col gap-0.5 text-[10px] text-[#3B4A6B]">
                  {upi && <b className="text-[11px] text-[#0F1B3D]">Scan to pay {rupee2(due)} by UPI</b>}
                  {upi && <span>UPI: {biz.upi_id}</span>}
                  {bill.notes && <span>{bill.notes}</span>}
                </div>
              </div>
            )}
          </div>
          <div className="flex w-full flex-col gap-1.5 text-[11px] sm:w-[270px]">
            <Row k={included ? "Services" : gstOn ? "Our fees (taxable)" : "Our fees"} v={rupee2(bill.subtotal)} />
            {gstOn && <Row k="CGST" v={rupee2(bill.total_gst / 2)} />}
            {gstOn && <Row k="SGST" v={rupee2(bill.total_gst / 2)} />}
            {!included && govt > 0 && <Row k="Government fees" v={rupee2(govt)} />}
            {!included && charges > 0 && <Row k="Printing and postal" v={rupee2(charges)} />}
            {Number(bill.discount) > 0 && <Row k="Discount" v={"−" + rupee2(bill.discount)} />}
            <div className="mt-0.5 flex items-baseline justify-between border-t-2 border-[#0F1B3D] pt-2.5"><span className="text-xs font-extrabold">Total</span><span className="text-xl font-bold" style={{ fontFamily: "Poppins, Inter, sans-serif" }}>{rupee2(bill.total_amount)}</span></div>
            {!isQuote && paid > 0 && <div className="flex justify-between font-bold text-[#2E7D52]"><span>Paid</span><span>{rupee2(paid)}</span></div>}
            {!isQuote && <div className="flex justify-between rounded-lg bg-[#FFF6DE] px-3 py-2 font-extrabold"><span>Balance due</span><span>{rupee2(due)}</span></div>}
            {included && govt > 0 && <p className="m-0 text-[10px] text-[#6B7896]">Includes government fees of {rupee2(govt)}.</p>}
            {included && charges > 0 && <p className="m-0 text-[10px] text-[#6B7896]">Includes printing and postal of {rupee2(charges)}.</p>}
            {isQuote && <div className="rounded-lg bg-[#FFF6DE] px-3 py-2 text-center text-[10.5px] font-bold text-[#7A5200]">Valid for {bill.quotation_validity || 30} days. Prices may change after that.</div>}
          </div>
        </section>

        <section className="mt-auto flex flex-wrap items-end justify-between gap-4 pb-2 pt-4">
          <div className="max-w-[440px] text-[9.5px] leading-relaxed text-[#55627F]">
            {govt > 0 && <p className="m-0">Government fees are collected on your behalf and paid to the department; GST does not apply to them. Approval and timelines depend on the department.</p>}
            <p className="m-0">This is a computer generated {isQuote ? "quotation" : "invoice"} and does not need a signature.</p>
          </div>
          <div className="text-right"><span className="block text-lg italic text-[#1A2E5A]" style={{ fontFamily: "Georgia, serif" }}>Thank you!</span><span className="text-[9.5px] text-[#55627F]">{biz?.instagram}</span></div>
        </section>
      </div>
      <footer className="flex justify-between bg-[#1A2E5A] px-6 py-2.5 text-[9.5px] text-[#C7D0E8] sm:px-10"><span>{[biz?.name ? biz.name.replace(/^DocuFast/, "DocuFast™") : "", biz?.phone, biz?.email].filter(Boolean).join(" · ")}</span><span>{bill.invoice_number}</span></footer>
    </div>
  );
}
const Row = ({ k, v }) => <div className="flex justify-between text-[#3B4A6B]"><span>{k}</span><span className="tabular-nums">{v}</span></div>;
