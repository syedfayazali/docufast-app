import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { rupee2, fmtDate, amountInWords, SHIP } from "@/lib/biz";

/**
 * The printed bill / quotation on one A4 page (design "A, Refined"): logo top left, number and date top
 * right, a three-part strip (billed to · payment · balance due), the services, then amount in words + UPI QR beside the totals. One 40px margin and one right edge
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
  // Government fees, printing and postal are inside the prices: shown as "includes" under the total.
  // The agent fee is never shown. Old-CRM bills kept govt + agent as one figure, so their govt line is not shown.
  const legacy = !!bill.legacy_id;
  const incGovt = items.reduce((a, it) => a + (Number(it.govt_fee) || 0) * (Number(it.quantity) || 0), 0) + (legacy ? 0 : Number(bill.govt_fees) || 0);
  const incPrint = Number(bill.printing_charges) || 0, incPost = Number(bill.postal_charges) || 0;
  const includes = [incGovt > 0 && `government & official fees ${rupee2(incGovt)}`, incPrint > 0 && `printing ${rupee2(incPrint)}`, incPost > 0 && `postal ${rupee2(incPost)}`].filter(Boolean);
  const total = Number(bill.total_amount) || 0;
  const paid = isQuote ? 0 : bill.status === "paid" ? total : Number(bill.advance_payment) || 0;
  const due = Math.max(0, total - paid);
  const method = bill.payment_method ? String(bill.payment_method).replace("_", " ").toUpperCase() : "";
  const upiId = String(biz?.upi_id || "").trim();
  const upi = upiId && due > 0 && !isQuote
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(biz.name || "DocuFast India")}&am=${due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(bill.invoice_number)}`
    : null;
  const title = isQuote ? "QUOTATION" : gstOn ? "TAX INVOICE" : "INVOICE";
  const tagline = biz?.tagline || "";
  const tagGold = (tagline.match(/Delivered.*$/) || [""])[0];
  const cols = gstOn ? 7 : 5;

  // Business (B2B) bills: company first, GSTIN, PO number and payment terms; a "Business" tag by the title.
  const b2b = !!(bill.customer_company || bill.customer_type === "business");
  const delivers = bill.delivery_through && bill.delivery_through !== "self_pickup";
  const payStatus = isQuote ? "" : bill.status === "paid" || (due === 0 && total > 0) ? "Paid in full" : paid > 0 ? (delivers ? "Part paid · balance on delivery" : "Part paid · balance at pickup") : "Not paid yet";

  const cell = "inv-cell border-b border-[#E3E8F2] px-2 py-2.5 align-top";
  return (
    <div className="invoice-doc mx-auto flex w-full max-w-[210mm] flex-col bg-white text-[#0F1B3D] shadow-card print:max-w-none print:shadow-none" style={{ fontFamily: "Inter, system-ui, sans-serif", minHeight: "297mm" }}>
      <div className="flex h-1.5"><span className="flex-[3]" style={{ background: NAVY }} /><span className="flex-1 bg-[#F5A623]" /></div>

      <div className="inv-body flex flex-1 flex-col px-6 pt-8 sm:px-10">
        {/* Header: logo + our details | title, number, date */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="relative inline-block self-start pr-2.5">
              <img src="/brand/docufast-logo.webp" alt="DocuFast India" className="inv-logo block h-[52px] w-auto" />
              <sup className="absolute right-0.5 top-[6px] text-[11px] font-bold" style={{ color: NAVY }}>™</sup>
            </span>
            {tagline && <span className="text-[11px] font-semibold" style={{ color: NAVY }}>{tagline.slice(0, tagline.length - tagGold.length)}<span className="text-[#D99A00]">{tagGold}</span></span>}
            <span className="text-[10.5px] leading-relaxed text-[#55627F]">
              {biz?.address}<br />
              {[biz?.gstin && `GSTIN ${biz.gstin}`, biz?.phone, biz?.website, biz?.email].filter(Boolean).join(" · ")}
            </span>
          </div>
          <div className="flex flex-col items-end">
            {biz?.branch && <span className="mb-2 rounded-[4px] px-3 py-1.5 text-[12px] font-extrabold uppercase tracking-[0.16em] text-white" style={{ background: NAVY, borderBottom: "3px solid #F5A623" }}>{/branch/i.test(biz.branch) ? biz.branch : `${biz.branch} Branch`}</span>}
            <span className="flex items-center gap-2">
              {b2b && <span className="rounded-[3px] border border-[#8A6400] px-1.5 py-px text-[9px] font-extrabold tracking-[0.18em] text-[#8A6400]">BUSINESS</span>}
              <span className="text-[11px] font-extrabold tracking-[0.28em] text-[#8A6400]">{title}</span>
            </span>
            <span className="text-[26px] font-bold leading-tight" style={POP}>{bill.invoice_number}</span>
            <table className="mt-1.5 text-[10.5px]"><tbody>
              <tr><td className="pr-2.5 text-[#6B7896]">Date</td><td className="text-right font-bold">{fmtDate(bill.date)}</td></tr>
              {bill.due_date && !isQuote && !b2b && <tr><td className="pr-2.5 text-[#6B7896]">Ready by</td><td className="text-right font-bold">{fmtDate(bill.due_date)}</td></tr>}
              {gstOn && <tr><td className="pr-2.5 text-[#6B7896]">Supply</td><td className="text-right font-bold">Telangana ({biz.state_code || "36"})</td></tr>}
            </tbody></table>
          </div>
        </header>

        {/* Billed to · Payment · Balance due */}
        <section className="inv-gap mt-6 grid overflow-hidden rounded-[6px] border border-[#D5DCE8] sm:grid-cols-[1fr_1fr_240px]">
          <div className="p-3.5 px-4">
            <div className={L}>{isQuote ? "Prepared for" : "Billed to"}</div>
            {b2b ? (
              <>
                <div className="mt-1.5 text-[14px] font-bold leading-tight">{bill.customer_company || bill.customer_name}</div>
                {bill.customer_gst && <div className="mt-1 inline-block rounded-[3px] bg-[#F1F4FA] px-1.5 py-0.5 text-[10.5px] font-bold tracking-wide">GSTIN {bill.customer_gst}</div>}
                <div className="mt-1 text-[10.5px] leading-relaxed text-[#3B4A6B]">
                  {bill.customer_address && <>{bill.customer_address}<br /></>}
                  {bill.customer_company && bill.customer_name && <>Attn: {bill.customer_name}</>}{bill.customer_phone && <> · +91 {bill.customer_phone}</>}
                </div>
              </>
            ) : (
              <>
                <div className="mt-1.5 text-[14px] font-bold">{bill.customer_name || "Walk-in customer"}</div>
                <div className="mt-0.5 text-[10.5px] leading-relaxed text-[#3B4A6B]">
                  {bill.customer_phone && <>+91 {bill.customer_phone}<br /></>}
                  {bill.customer_address && <>{bill.customer_address}<br /></>}
                  {bill.customer_gst && <>GSTIN {bill.customer_gst}</>}
                </div>
              </>
            )}
          </div>
          <div className="border-t border-[#E3E8F2] p-3.5 px-4 sm:border-l sm:border-t-0">
            {b2b ? (
              <>
                <div className={L}>Order details</div>
                <table className="mt-1.5 text-[10.5px]"><tbody>
                  {bill.po_number && <tr><td className="pr-3 text-[#6B7896]">PO number</td><td className="font-semibold">{bill.po_number}</td></tr>}
                  <tr><td className="pr-3 text-[#6B7896]">Terms</td><td className="font-semibold">{bill.payment_terms || "Due on receipt"}</td></tr>
                  {bill.due_date && !isQuote && <tr><td className="pr-3 text-[#6B7896]">Due date</td><td className="font-semibold">{fmtDate(bill.due_date)}</td></tr>}
                  <tr><td className="pr-3 text-[#6B7896]">Delivery</td><td className="font-semibold">{delivers ? DELIVERY[bill.delivery_through] : "Counter pickup"}</td></tr>
                </tbody></table>
              </>
            ) : (
              <>
                <div className={L}>Delivery</div>
                <div className="mt-1.5 text-[10.5px] leading-relaxed text-[#3B4A6B]">
                  <span className="block text-[12px] font-semibold text-[#0F1B3D]">{delivers ? DELIVERY[bill.delivery_through] : "Collect from our counter"}</span>
                  {delivers ? "To the billing address" : biz?.address}
                  {bill.due_date && <><br />Ready by {fmtDate(bill.due_date)}</>}
                </div>
              </>
            )}
          </div>
          <div className="p-3.5 px-4 text-white" style={{ background: NAVY }}>
            <div className={L + " !text-[#AFC0E6]"}>{isQuote ? "Quotation total" : due > 0 ? "Balance due" : "Amount paid"}</div>
            <div className="mt-1 text-[26px] font-bold leading-tight tabular-nums" style={POP}>{rupee2(isQuote ? total : due > 0 ? due : total)}</div>
            <div className="text-[10px] text-[#C7D0E8]">{isQuote ? "Estimate" : due > 0 ? (b2b && bill.due_date ? `Pay by ${fmtDate(bill.due_date)}` : `of ${rupee2(total)} total`) : "Thank you"}</div>
          </div>
        </section>

        {/* Services */}
        <table className="inv-gap mt-6 w-full border-collapse text-[11.5px]">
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
              const q = Number(it.quantity) || 0, p = Number(it.unit_price) || 0;
              return (
                <React.Fragment key={i}>
                  <tr>
                    <td className={`${cell} text-[#6B7896]`}>{i + 1}</td>
                    <td className={cell}><span className="font-semibold">{it.product_name}</span>{it.size_type && <span className="mt-0.5 block text-[10px] text-[#6B7896]">{it.size_type}</span>}</td>
                    {gstOn && <td className={`${cell} text-[#6B7896]`}>{it.hsn_code || "—"}</td>}
                    <td className={`${cell} text-right tabular-nums`}>{q}</td>
                    <td className={`${cell} text-right tabular-nums`}>{p.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                    {gstOn && <td className={`${cell} text-right text-[#6B7896]`}>{it.gst_rate ? `${it.gst_rate}%` : "—"}</td>}
                    <td className={`${cell} text-right font-semibold tabular-nums`}>{(q * p).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                  </tr>
                </React.Fragment>
              );
            })}
            {items.length === 0 && <tr><td colSpan={cols} className={cell + " text-[#6B7896]"}>No services listed.</td></tr>}
          </tbody>
        </table>

        {/* Words + pay | totals (right edge = Amount column edge) */}
        <section className="inv-gap mt-5 flex flex-wrap items-start justify-between gap-6 px-2 sm:flex-nowrap">
          <div className="flex min-w-[240px] flex-1 flex-col gap-3">
            <div><div className={L}>Amount in words</div><div className="mt-1 text-[11.5px] font-semibold">{amountInWords(total)}</div></div>
            {gstOn && (
              <table className="w-full text-[10px]">
                <thead><tr className="text-right text-[#6B7896]"><th className="pb-1 text-left">GST summary</th><th className="pb-1">Taxable</th><th className="pb-1">CGST</th><th className="pb-1">SGST</th></tr></thead>
                <tbody><tr className="border-t border-[#E3E8F2] text-right"><td className="py-1.5 text-left">All</td><td>{Number(bill.subtotal).toFixed(2)}</td><td>{(bill.total_gst / 2).toFixed(2)}</td><td>{(bill.total_gst / 2).toFixed(2)}</td></tr></tbody>
              </table>
            )}
            {(() => {
              // Owed: pay by UPI. Paid (or a quotation): the DocuFast app. The Google review QR has its own place below.
              const qr = upi
                ? { v: upi, t: `Scan to pay ${rupee2(due)}`, l: [`UPI: ${upiId}`, "Any UPI app · the amount fills in"] }
                : { v: biz?.app_url || "https://app.docufastindia.com", t: "Get the DocuFast app", l: ["Track your orders, reorder in one tap,", "and keep your documents safe."] };
              return (
                <div className="flex items-center gap-3.5 rounded-[6px] border border-[#D5DCE8] p-3">
                  <QRCodeSVG value={qr.v} size={84} className="inv-qr shrink-0 bg-white" level="M" fgColor={NAVY} />
                  <div className="flex flex-col gap-0.5 text-[10.5px] leading-relaxed text-[#3B4A6B]">
                    <b className="text-[12px] text-[#0F1B3D]">{qr.t}</b>
                    {qr.l.map((x) => <span key={x}>{x}</span>)}
                    {bill.notes && <span className="mt-1 font-semibold text-[#0F1B3D]">Note: {bill.notes}</span>}
                  </div>
                </div>
              );
            })()}
          </div>
          <div className="flex w-full flex-col gap-[7px] text-[11.5px] sm:w-[262px]">
            <Row k={gstOn ? "Services (taxable)" : "Services"} v={rupee2(bill.subtotal)} />
            {includes.length > 0 && (
              <div className="-mt-1 flex flex-col gap-0.5 border-l-2 border-[#E3E8F2] pl-2.5 text-[10.5px] text-[#6B7896]">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.12em]">Included in the above</span>
                {incGovt > 0 && <div className="flex justify-between"><span>Government & official fees</span><span className="tabular-nums">{rupee2(incGovt)}</span></div>}
                {incPrint > 0 && <div className="flex justify-between"><span>Printing</span><span className="tabular-nums">{rupee2(incPrint)}</span></div>}
                {incPost > 0 && <div className="flex justify-between"><span>Postal</span><span className="tabular-nums">{rupee2(incPost)}</span></div>}
              </div>
            )}
            {bill.delivery_charge != null && <Fee k="Delivery charges" v={Number(bill.delivery_charge)} list={SHIP.delivery} />}
            {bill.packing_charge != null && <Fee k="Packing & handling" v={Number(bill.packing_charge)} list={SHIP.packing} />}
            {bill.delivery_charge != null && Number(bill.delivery_charge) === 0 && Number(bill.packing_charge || 0) === 0 && <div className="-mt-1 text-left text-[10px] font-semibold text-[#2E7D52]">Free delivery &amp; packing on orders of ₹{SHIP.freeFrom}+</div>}
            {Number(bill.delivery_charge || 0) + Number(bill.packing_charge || 0) > 0 && Number(bill.subtotal) < SHIP.freeFrom && <div className="-mt-1 text-left text-[10px] font-semibold text-[#8A6400]">Add ₹{Math.ceil(SHIP.freeFrom - Number(bill.subtotal))} more for free delivery and packing</div>}
            {gstOn && <Row k="CGST" v={rupee2(bill.total_gst / 2)} />}
            {gstOn && <Row k="SGST" v={rupee2(bill.total_gst / 2)} />}
            {Number(bill.discount) > 0 && <Row k="Discount" v={"−" + rupee2(bill.discount)} />}
            <div className="mt-0.5 flex items-baseline justify-between pt-2.5" style={{ borderTop: "2px solid #0B2A5B" }}><b className="text-[12.5px]">Total</b><b className="text-[22px] tabular-nums" style={POP}>{rupee2(total)}</b></div>
            {!isQuote && paid > 0 && <div className="flex justify-between font-bold text-[#2E7D52]"><span>{due > 0 ? "Advance paid" : "Paid"}</span><span className="tabular-nums">{rupee2(paid)}</span></div>}
            {!isQuote && <div className="flex justify-between border-y border-[#D5DCE8] bg-[#F7F9FC] px-2 py-2 font-extrabold"><span>Balance due</span><span className="tabular-nums">{rupee2(due)}</span></div>}
            {isQuote && <div className="border-y border-[#D5DCE8] bg-[#F7F9FC] px-2 py-2 text-center text-[10.5px] font-bold text-[#3B4A6B]">Valid for {bill.quotation_validity || 30} days. Prices may change after that.</div>}

          </div>
        </section>

        {/* Order summary · stamp and signature */}
        <section className="inv-gap mt-7 grid gap-6 border-t border-[#D5DCE8] px-2 pt-4 sm:grid-cols-[1fr_262px]">
          <div>
            <div>
              <div className={L}>{isQuote ? "Quotation summary" : "Order summary"}</div>
              <table className="mt-1.5 text-[10.5px]"><tbody>
                <tr><td className="py-0.5 pr-4 text-[#6B7896]">Services</td><td className="font-semibold">{items.length}</td></tr>
                <tr><td className="py-0.5 pr-4 text-[#6B7896]">Quantity</td><td className="font-semibold">{items.reduce((t, it) => t + (Number(it.quantity) || 0), 0)}</td></tr>
                {!isQuote && <tr><td className="py-0.5 pr-4 text-[#6B7896]">Payment</td><td className="font-semibold">{payStatus}{method && paid > 0 ? ` · ${method}` : ""}</td></tr>}
                {isQuote && <tr><td className="py-0.5 pr-4 text-[#6B7896]">Valid for</td><td className="font-semibold">{bill.quotation_validity || 30} days</td></tr>}
              </tbody></table>
            </div>
            {String(biz?.review_url || "").trim() && (
              <div className="inv-review mt-4 flex items-center gap-3 rounded-[6px] border border-[#D5DCE8] p-2.5 pr-4">
                <QRCodeSVG value={String(biz.review_url).trim()} size={64} level="M" fgColor="#0F1B3D" className="inv-qr2 shrink-0" />
                <div className="text-[10.5px] leading-snug text-[#3B4A6B]">
                  <p className="m-0 text-[12px] font-bold text-[#0F1B3D]">Write us a review on <span className="font-extrabold"><span className="text-[#4285F4]">G</span><span className="text-[#EA4335]">o</span><span className="text-[#FBBC05]">o</span><span className="text-[#4285F4]">g</span><span className="text-[#34A853]">l</span><span className="text-[#EA4335]">e</span></span></p>
                  <p className="m-0 text-[13px] tracking-[2px] text-[#F5A623]">★★★★★</p>
                  <p className="m-0">Scan with your phone camera. It takes a minute and helps others find us.</p>
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-col items-center text-center">
            <span className="text-[10px] font-semibold text-[#3B4A6B]">For {biz?.name ? biz.name.replace(/^DocuFast/, "DocuFast™") : "DocuFast™ India"}</span>
            <img src="/brand/docufast-stamp.webp" alt="DocuFast India stamp" className="inv-stamp my-1 h-[108px] w-auto" style={{ mixBlendMode: "multiply" }} />
            <span className="w-40 border-t border-[#0F1B3D] pt-1 text-[10px] font-semibold text-[#0F1B3D]">Authorised signatory</span>
          </div>
        </section>

        <section className="inv-end mt-auto pt-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#D5DCE8] pt-3">
            <div className="max-w-[470px] text-[9.5px] leading-relaxed text-[#55627F]">
              {incGovt > 0 && <p className="m-0">Government fees are paid to the department on your behalf; GST does not apply to them. Approval and timelines depend on the department.</p>}
              <p className="m-0">This is a computer-generated {isQuote ? "quotation" : "invoice"} with a digital stamp; no physical signature is required.</p>
            </div>
            <div className="text-right text-[10.5px]">
              <p className="m-0 font-bold" style={{ color: NAVY }}>Thank you for choosing {biz?.name || "DocuFast India"}.</p>
              <p className="m-0 text-[#55627F]">Follow us on Instagram {biz?.instagram || "@docufast.india"}</p>
            </div>
          </div>
        </section>
      </div>
      <footer className="inv-foot mt-4 flex flex-wrap items-center justify-between gap-2 px-6 py-2.5 text-[9.5px] text-[#C7D0E8] sm:px-10" style={{ background: NAVY }}>
        <span>{[biz?.phone, biz?.email, biz?.website].filter(Boolean).join("  |  ")}</span>
        <span className="text-[11px] font-semibold text-white">Documents Made Easy, <span className="text-[#F5A623]">Delivered To You.</span></span>
      </footer>
    </div>
  );
}
const Fee = ({ k, v, list }) => (
  <div className="flex justify-between text-[#3B4A6B]"><span>{k}</span>
    {v > 0 ? <span className="tabular-nums">{rupee2(v)}</span> : <span className="tabular-nums"><s className="text-[#9AA5BD]">{rupee2(list)}</s> <b className="ml-1 text-[#2E7D52]">FREE</b></span>}
  </div>
);
const Row = ({ k, v }) => <div className="flex justify-between text-[#3B4A6B]"><span>{k}</span><span className="tabular-nums">{v}</span></div>;
