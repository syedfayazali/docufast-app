import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { ShieldCheck, Printer, Zap, Truck, Lock, Instagram } from "lucide-react";
import { rupee2, fmtDate, amountInWords } from "@/lib/biz";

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

  const payLines = isQuote
    ? [`Valid for ${bill.quotation_validity || 30} days`, "Prices may change after that"]
    : bill.status === "paid" ? [`Paid in full${method ? ` by ${method}` : ""}`, "Thank you"]
      : paid > 0 ? [`Advance ${rupee2(paid)}${method ? ` by ${method}` : ""}`, bill.delivery_through && bill.delivery_through !== "self_pickup" ? "Balance on delivery" : "Balance at pickup"]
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
                  {upi && <span>UPI: {upiId}</span>}
                  {upi && <span>Any UPI app · the amount fills in</span>}
                  {bill.notes && <span className={upi ? "mt-1" : ""}>{bill.notes}</span>}
                </div>
              </div>
            )}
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
            {gstOn && <Row k="CGST" v={rupee2(bill.total_gst / 2)} />}
            {gstOn && <Row k="SGST" v={rupee2(bill.total_gst / 2)} />}
            {Number(bill.discount) > 0 && <Row k="Discount" v={"−" + rupee2(bill.discount)} />}
            <div className="mt-0.5 flex items-baseline justify-between pt-2.5" style={{ borderTop: "2px solid #0B2A5B" }}><b className="text-[12.5px]">Total</b><b className="text-[22px] tabular-nums" style={POP}>{rupee2(total)}</b></div>
            {!isQuote && paid > 0 && <div className="flex justify-between font-bold text-[#2E7D52]"><span>{due > 0 ? "Advance paid" : "Paid"}</span><span className="tabular-nums">{rupee2(paid)}</span></div>}
            {!isQuote && <div className="flex justify-between rounded-lg bg-[#FFF6DE] px-3 py-2 font-extrabold"><span>Balance due</span><span className="tabular-nums">{rupee2(due)}</span></div>}
            {isQuote && <div className="rounded-lg bg-[#FFF6DE] px-3 py-2 text-center text-[10.5px] font-bold text-[#7A5200]">Valid for {bill.quotation_validity || 30} days. Prices may change after that.</div>}

          </div>
        </section>

        {/* Order summary · signature */}
        <section className="mt-6 grid gap-4 px-2 sm:grid-cols-[1fr_262px]">
          <div className="rounded-xl border border-[#E3E8F2] p-3.5">
            <div className={L}>{isQuote ? "Quotation summary" : "Order summary"}</div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[10.5px]">
              <dt className="text-[#6B7896]">Services</dt><dd className="font-semibold">{items.length}</dd>
              <dt className="text-[#6B7896]">Total quantity</dt><dd className="font-semibold">{items.reduce((t, it) => t + (Number(it.quantity) || 0), 0)}</dd>
              <dt className="text-[#6B7896]">Delivery</dt><dd className="font-semibold">{DELIVERY[bill.delivery_through] || "Self pickup"}</dd>
              {bill.due_date && <><dt className="text-[#6B7896]">Ready by</dt><dd className="font-semibold">{fmtDate(bill.due_date)}</dd></>}
              {!isQuote && method && <><dt className="text-[#6B7896]">Paid by</dt><dd className="font-semibold">{method}</dd></>}
            </dl>
            {bill.delivery_through && bill.delivery_through !== "self_pickup" && (bill.customer_address || bill.customer_phone) && (
              <div className="mt-2.5 border-t border-dashed border-[#E3E8F2] pt-2 text-[10.5px]">
                <span className={L}>Deliver to</span>
                <p className="m-0 mt-0.5 font-semibold">{bill.customer_name}</p>
                <p className="m-0 text-[#3B4A6B]">{[bill.customer_address, bill.customer_phone && `+91 ${bill.customer_phone}`].filter(Boolean).join(" · ")}</p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Seal />
            <div className="text-[10px] leading-relaxed text-[#3B4A6B]">
              {!isQuote && due === 0 && total > 0 && <span className="mb-1 inline-block rounded-md border-2 border-[#2E7D52] px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-[#2E7D52]">PAID IN FULL</span>}
              <p className="m-0">Digitally signed by the authorised signatory of {biz?.name || "DocuFast India"}. No physical signature needed.</p>
            </div>
          </div>
        </section>

        <section className="mt-auto pt-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#E3E8F2] pt-4">
            <div className="max-w-[440px] text-[9.5px] leading-relaxed text-[#55627F]">
              {incGovt > 0 && <p className="m-0">Government fees are paid to the department on your behalf; GST does not apply to them. Approval and timelines depend on the department.</p>}
              <p className="m-0">This is a computer generated {isQuote ? "quotation" : "invoice"}. Please keep it for your records.</p>
            </div>
            <div className="text-right"><span className="block text-xl italic" style={{ fontFamily: "Georgia, serif", color: NAVY }}>Thank you!</span><span className="text-[10px] text-[#55627F]">We appreciate your trust in {biz?.name || "DocuFast India"}.</span></div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-[#F6F8FC] px-4 py-3">
            {[[ShieldCheck, "Trusted handling"], [Printer, "Quality printing"], [Zap, "Fast processing"], [Truck, "Doorstep delivery"], [Lock, "Secure & private"]].map(([I, t]) => (
              <span key={t} className="flex items-center gap-1.5 text-[10px] font-semibold text-[#0F1B3D]"><I className="h-3.5 w-3.5" style={{ color: NAVY }} />{t}</span>
            ))}
            {biz?.instagram && <span className="flex items-center gap-1.5 text-[10px] font-bold" style={{ color: NAVY }}><Instagram className="h-3.5 w-3.5" />{biz.instagram}</span>}
          </div>
        </section>
      </div>
      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-[10px] text-[#C7D0E8] sm:px-10" style={{ background: NAVY }}>
        <span>{[biz?.phone, biz?.email, biz?.website].filter(Boolean).join(" · ")}</span>
        <span className="text-[12px] font-bold italic text-white">Documents Made Easy, <span className="text-[#F5A623]">Delivered To You.</span></span>
        <span>{bill.invoice_number}</span>
      </footer>
    </div>
  );
}
const Row = ({ k, v }) => <div className="flex justify-between text-[#3B4A6B]"><span>{k}</span><span className="tabular-nums">{v}</span></div>;

/** DocuFast's own round seal (drawn, not a scan): name around the edge, logo in the middle. */
function Seal() {
  return (
    <svg viewBox="0 0 120 120" className="h-[86px] w-[86px] shrink-0 -rotate-6" aria-label="DocuFast India seal">
      <defs><path id="sealRing" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
      <circle cx="60" cy="60" r="57" fill="none" stroke="#1F3F8A" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="34" fill="none" stroke="#1F3F8A" strokeWidth="1.2" />
      <text fontSize="10.5" fontWeight="800" letterSpacing="2.2" fill="#1F3F8A" fontFamily="Inter, sans-serif">
        <textPath href="#sealRing" startOffset="0">DOCUFAST INDIA ★ MAHABUBNAGAR ★</textPath>
      </text>
      <image href="/logo-256.webp" x="40" y="34" width="40" height="40" />
      <text x="60" y="86" textAnchor="middle" fontSize="7.5" fontWeight="800" letterSpacing="1.5" fill="#1F3F8A" fontFamily="Inter, sans-serif">VERIFIED</text>
    </svg>
  );
}
