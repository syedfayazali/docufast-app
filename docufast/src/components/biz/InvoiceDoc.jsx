import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { rupee2, fmtDate, amountInWords } from "@/lib/biz";

/**
 * The printed bill / quotation on one A4 page (design "A, Refined"): logo top left, number and date top
 * right, a three-part strip (billed to · payment · balance due), the services with each government fee
 * on its own line, then amount in words + UPI QR beside the totals. One 40px margin and one right edge
 * for every amount. Without a GSTIN it is an "INVOICE" with no GST (DocuFast isn't GST-registered);
 * with one it becomes a "TAX INVOICE" with SAC and CGST/SGST. Print with window.print().
 */
const NAVY = "#0B2A5B";
const POP = { fontFamily: "Poppins, Inter, sans-serif" };
const L = "text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#6B7896]";
const DELIVERY = { doorstep_delivery: "Doorstep", courier: "Courier", self_pickup: "Self pickup" };

export default function InvoiceDoc({ bill, biz }) {
  const gstOn = !!(biz?.gstin && Number(bill.total_gst) > 0);
  const isQuote = bill.document_type === "quotation";
  const items = bill.items || [];
  // Old-CRM bills already include government fees and printing/postal in the item prices,
  // so there those amounts are shown as "includes" and the sums on the page add up.
  const included = !!bill.legacy_id;
  const govt = items.reduce((s, it) => s + (Number(it.govt_fee) || 0) * (Number(it.quantity) || 0), 0) || Number(bill.govt_fees) || 0;
  const charges = (Number(bill.printing_charges) || 0) + (Number(bill.postal_charges) || 0);
  const total = Number(bill.total_amount) || 0;
  const paid = isQuote ? 0 : bill.status === "paid" ? total : Number(bill.advance_payment) || 0;
  const due = Math.max(0, total - paid);
  const method = bill.payment_method ? String(bill.payment_method).replace("_", " ").toUpperCase() : "";
  const upi = biz?.upi_id && due > 0 && !isQuote
    ? `upi://pay?pa=${encodeURIComponent(biz.upi_id)}&pn=${encodeURIComponent(biz.name || "DocuFast India")}&am=${due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(bill.invoice_number)}`
    : null;
  const title = isQuote ? "QUOTATION" : gstOn ? "TAX INVOICE" : "INVOICE";
  const tagline = biz?.tagline || "";
  const tagGold = (tagline.match(/Delivered.*$/) || [""])[0];
  const cols = gstOn ? 7 : 5;

  const payLines = isQuote
    ? [`Valid for ${bill.quotation_validity || 30} days`, "Prices may change after that"]
    : bill.status === "paid" ? [`Paid in full${method ? ` by ${method}` : ""}`, "Thank you"]
      : paid > 0 ? [`Advance ${rupee2(paid)}${method ? ` by ${method}` : ""}`, "Balance at pickup"]
        : ["Not paid yet", upi ? "Scan the QR below to pay" : "Pay at the counter"];

  const cell = "border-b border-[#E3E8F2] px-2 py-2.5 align-top";
  return (
    <div className="invoice-doc mx-auto flex w-full max-w-[210mm] flex-col bg-white text-[#0F1B3D] shadow-card print:max-w-none print:shadow-none" style={{ fontFamily: "Inter, system-ui, sans-serif", minHeight: "297mm" }}>
      <div className="flex h-1.5"><span className="flex-[3]" style={{ background: NAVY }} /><span className="flex-1 bg-[#F5A623]" /></div>

      <div className="flex flex-1 flex-col px-6 pt-8 sm:px-10">
        {/* Header: logo + our details | title, number, date */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="relative inline-block self-start pr-2.5">
              <img src="/brand/docufast-logo.webp" alt="DocuFast India" className="block h-[52px] w-auto" />
              <sup className="absolute right-0.5 top-[6px] text-[11px] font-bold" style={{ color: NAVY }}>™</sup>
            </span>
            {tagline && <span className="text-[11px] font-semibold" style={{ color: NAVY }}>{tagline.slice(0, tagline.length - tagGold.length)}<span className="text-[#D99A00]">{tagGold}</span></span>}
            <span className="text-[10.5px] leading-relaxed text-[#55627F]">
              {biz?.address}<br />
              {[biz?.gstin && `GSTIN ${biz.gstin}`, biz?.phone, biz?.website, biz?.email].filter(Boolean).join(" · ")}
            </span>
          </div>
          <div className="flex flex-col items-end pt-1">
            <span className="text-[11px] font-extrabold tracking-[0.28em] text-[#8A6400]">{title}</span>
            <span className="text-[26px] font-bold leading-tight" style={POP}>{bill.invoice_number}</span>
            <table className="mt-1.5 text-[10.5px]"><tbody>
              <tr><td className="pr-2.5 text-[#6B7896]">Date</td><td className="text-right font-bold">{fmtDate(bill.date)}</td></tr>
              {bill.due_date && !isQuote && <tr><td className="pr-2.5 text-[#6B7896]">Ready by</td><td className="text-right font-bold">{fmtDate(bill.due_date)}</td></tr>}
              <tr><td className="pr-2.5 text-[#6B7896]">Delivery</td><td className="text-right font-bold">{DELIVERY[bill.delivery_through] || "Self pickup"}</td></tr>
              {gstOn && <tr><td className="pr-2.5 text-[#6B7896]">Supply</td><td className="text-right font-bold">Telangana ({biz.state_code || "36"})</td></tr>}
            </tbody></table>
          </div>
        </header>

        {/* Billed to · Payment · Balance due */}
        <section className="mt-6 grid overflow-hidden rounded-xl border border-[#E3E8F2] sm:grid-cols-[1fr_1fr_240px]">
          <div className="p-3.5 px-4">
            <div className={L}>{isQuote ? "Prepared for" : "Billed to"}</div>
            <div className="mt-1.5 text-[14px] font-bold">{bill.customer_name || "Walk-in customer"}</div>
            <div className="mt-0.5 text-[10.5px] leading-relaxed text-[#3B4A6B]">
              {bill.customer_phone && <>+91 {bill.customer_phone}<br /></>}
              {bill.customer_address && <>{bill.customer_address}<br /></>}
              {bill.customer_gst && <>GSTIN {bill.customer_gst}</>}
            </div>
          </div>
          <div className="border-t border-[#E3E8F2] p-3.5 px-4 sm:border-l sm:border-t-0">
            <div className={L}>{isQuote ? "Validity" : "Payment"}</div>
            <div className="mt-1.5 text-[11px] leading-[1.7] text-[#3B4A6B]">{payLines[0]}<br />{payLines[1]}</div>
          </div>
          <div className="p-3.5 px-4 text-white" style={{ background: NAVY }}>
            <div className={L + " !text-[#AFC0E6]"}>{isQuote ? "Quotation total" : due > 0 ? "Balance due" : "Amount paid"}</div>
            <div className="mt-1 text-[26px] font-bold leading-tight tabular-nums" style={POP}>{rupee2(isQuote ? total : due > 0 ? due : total)}</div>
            <div className="text-[10px] text-[#C7D0E8]">{isQuote ? "Estimate" : due > 0 ? `of ${rupee2(total)}` : `Paid${method ? " · " + method : ""}`}</div>
          </div>
        </section>

        {/* Services */}
        <table className="mt-6 w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="text-[9.5px] uppercase tracking-[0.12em] text-[#6B7896]" style={{ borderBottom: "1.5px solid #0F1B3D" }}>
              <th className="w-7 px-2 py-2 text-left">#</th>
              <th className="px-2 py-2 text-left">Service</th>
              {gstOn && <th className="px-2 py-2 text-left">SAC</th>}
              <th className="w-[50px] px-2 py-2 text-right">Qty</th>
              <th className="w-[90px] px-2 py-2 text-right">Rate</th>
              {gstOn && <th className="w-[50px] px-2 py-2 text-right">GST</th>}
              <th className="w-[100px] px-2 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const q = Number(it.quantity) || 0, p = Number(it.unit_price) || 0, g = Number(it.govt_fee) || 0;
              return (
                <React.Fragment key={i}>
                  <tr>
                    <td className={`${g ? "pb-1" : ""} ${g ? "px-2 pt-2.5" : cell} text-[#6B7896]`}>{i + 1}</td>
                    <td className={g ? "px-2 pb-1 pt-2.5 align-top" : cell}><span className="font-semibold">{it.product_name}</span>{it.size_type && <span className="mt-0.5 block text-[10px] text-[#6B7896]">{it.size_type}</span>}</td>
                    {gstOn && <td className={`${g ? "px-2 pb-1 pt-2.5 align-top" : cell} text-[#6B7896]`}>{it.hsn_code || "—"}</td>}
                    <td className={`${g ? "px-2 pb-1 pt-2.5 align-top" : cell} text-right tabular-nums`}>{q}</td>
                    <td className={`${g ? "px-2 pb-1 pt-2.5 align-top" : cell} text-right tabular-nums`}>{p.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                    {gstOn && <td className={`${g ? "px-2 pb-1 pt-2.5 align-top" : cell} text-right text-[#6B7896]`}>{it.gst_rate ? `${it.gst_rate}%` : "—"}</td>}
                    <td className={`${g ? "px-2 pb-1 pt-2.5 align-top" : cell} text-right font-semibold tabular-nums`}>{(q * p).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                  </tr>
                  {g > 0 && (
                    <tr className="text-[10.5px]">
                      <td className="border-b border-[#E3E8F2]" />
                      <td className="border-b border-[#E3E8F2] px-2 pb-2.5 text-[#3B4A6B]">↳ Government fee, paid to the department · no GST</td>
                      {gstOn && <td className="border-b border-[#E3E8F2]" />}
                      <td className="border-b border-[#E3E8F2] px-2 pb-2.5 text-right tabular-nums">{q}</td>
                      <td className="border-b border-[#E3E8F2] px-2 pb-2.5 text-right tabular-nums">{g.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                      {gstOn && <td className="border-b border-[#E3E8F2] px-2 pb-2.5 text-right text-[#6B7896]">—</td>}
                      <td className="border-b border-[#E3E8F2] px-2 pb-2.5 text-right font-semibold tabular-nums">{(q * g).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {items.length === 0 && <tr><td colSpan={cols} className={cell + " text-[#6B7896]"}>No services listed.</td></tr>}
          </tbody>
        </table>

        {/* Words + pay | totals (right edge = Amount column edge) */}
        <section className="mt-5 flex flex-wrap items-start justify-between gap-6 px-2 sm:flex-nowrap">
          <div className="flex min-w-[240px] flex-1 flex-col gap-3">
            <div><div className={L}>Amount in words</div><div className="mt-1 text-[11.5px] font-semibold">{amountInWords(total)}</div></div>
            {gstOn && (
              <table className="w-full text-[10px]">
                <thead><tr className="text-right text-[#6B7896]"><th className="pb-1 text-left">GST summary</th><th className="pb-1">Taxable</th><th className="pb-1">CGST</th><th className="pb-1">SGST</th></tr></thead>
                <tbody><tr className="border-t border-[#E3E8F2] text-right"><td className="py-1.5 text-left">All</td><td>{Number(bill.subtotal).toFixed(2)}</td><td>{(bill.total_gst / 2).toFixed(2)}</td><td>{(bill.total_gst / 2).toFixed(2)}</td></tr></tbody>
              </table>
            )}
            {(upi || bill.notes) && (
              <div className="flex items-center gap-3.5 rounded-xl bg-[#F6F8FC] p-3">
                {upi && <QRCodeSVG value={upi} size={84} level="M" fgColor={NAVY} className="shrink-0 rounded-md bg-white p-1" />}
                <div className="flex flex-col gap-0.5 text-[10.5px] leading-relaxed text-[#3B4A6B]">
                  {upi && <b className="text-[12px] text-[#0F1B3D]">Scan to pay {rupee2(due)}</b>}
                  {upi && <span>UPI: {biz.upi_id}</span>}
                  {upi && <span>Any UPI app · the amount fills in</span>}
                  {bill.notes && <span className={upi ? "mt-1" : ""}>{bill.notes}</span>}
                </div>
              </div>
            )}
          </div>
          <div className="flex w-full flex-col gap-[7px] text-[11.5px] sm:w-[262px]">
            <Row k={included ? "Services" : gstOn ? "Our fees (taxable)" : "Our fees"} v={rupee2(bill.subtotal)} />
            {gstOn && <Row k="CGST" v={rupee2(bill.total_gst / 2)} />}
            {gstOn && <Row k="SGST" v={rupee2(bill.total_gst / 2)} />}
            {!included && govt > 0 && <Row k="Government fees" v={rupee2(govt)} />}
            {!included && charges > 0 && <Row k="Printing and postal" v={rupee2(charges)} />}
            {Number(bill.discount) > 0 && <Row k="Discount" v={"−" + rupee2(bill.discount)} />}
            <div className="mt-0.5 flex items-baseline justify-between pt-2.5" style={{ borderTop: "2px solid #0B2A5B" }}><b className="text-[12.5px]">Total</b><b className="text-[22px] tabular-nums" style={POP}>{rupee2(total)}</b></div>
            {!isQuote && paid > 0 && <div className="flex justify-between font-bold text-[#2E7D52]"><span>{due > 0 ? "Advance paid" : "Paid"}</span><span className="tabular-nums">{rupee2(paid)}</span></div>}
            {!isQuote && <div className="flex justify-between rounded-lg bg-[#FFF6DE] px-3 py-2 font-extrabold"><span>Balance due</span><span className="tabular-nums">{rupee2(due)}</span></div>}
            {isQuote && <div className="rounded-lg bg-[#FFF6DE] px-3 py-2 text-center text-[10.5px] font-bold text-[#7A5200]">Valid for {bill.quotation_validity || 30} days. Prices may change after that.</div>}
            {included && govt > 0 && <p className="m-0 text-[10px] text-[#6B7896]">Includes government fees of {rupee2(govt)}.</p>}
            {included && charges > 0 && <p className="m-0 text-[10px] text-[#6B7896]">Includes printing and postal of {rupee2(charges)}.</p>}
          </div>
        </section>

        <section className="mt-auto flex flex-wrap items-end justify-between gap-4 border-t border-[#E3E8F2] py-4">
          <div className="max-w-[480px] text-[9.5px] leading-relaxed text-[#55627F]">
            {govt > 0 && <p className="m-0">Government fees are collected on your behalf and paid to the department; GST does not apply to them.</p>}
            <p className="m-0">This is a computer generated {isQuote ? "quotation" : "invoice"} and does not need a signature.</p>
          </div>
          <div className="text-right"><span className="block text-lg italic" style={{ fontFamily: "Georgia, serif", color: NAVY }}>Thank you!</span><span className="text-[9.5px] text-[#55627F]">{biz?.instagram}</span></div>
        </section>
      </div>
      <footer className="flex justify-between px-6 py-2.5 text-[9.5px] text-[#C7D0E8] sm:px-10" style={{ background: NAVY }}>
        <span>{[biz?.name ? biz.name.replace(/^DocuFast/, "DocuFast™") : "", biz?.phone, biz?.email].filter(Boolean).join(" · ")}</span>
        <span>{bill.invoice_number}</span>
      </footer>
    </div>
  );
}
const Row = ({ k, v }) => <div className="flex justify-between text-[#3B4A6B]"><span>{k}</span><span className="tabular-nums">{v}</span></div>;
