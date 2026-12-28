import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Box, Check, Info, Lock, MapPin, Store, Truck, Home as HomeIcon } from "lucide-react";
import Header from "@/components/Header";
import AddressPicker, { formatAddressFull } from "@/components/AddressPicker";
import { useAuth } from "@/lib/AuthContext";
import { backend } from "@/api/backend";
import { ButtonLoader, PaymentProcessing, SearchingLoader } from "@/components/loaders";
import { SERVICES, ZONES, OFFICE, DELIVERY_FEE, inr, shipmentsApi, payAndVerify } from "@/lib/delivery";

const STEPS = ["Price", "Details", "Pay"];
const PIN_RE = /^[1-9][0-9]{5}$/;
const digits10 = (v) => String(v || "").replace(/\D/g, "").slice(-10);

function Field({ label, error, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-bold text-navy">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] font-medium text-red-600">{error}</span>}
    </label>
  );
}
const inputCls = (err) =>
  `w-full rounded-xl border bg-white px-3.5 py-3 text-[15px] outline-none focus:border-gold ${err ? "border-red-400" : "border-input"}`;

export default function SendParcel() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [addressId, setAddressId] = useState(null);
  const [f, setF] = useState({
    sender_name: "", sender_phone: "", sender_address: "", sender_pin: "",
    receiver_name: "", receiver_phone: "", receiver_address: "", receiver_pin: "",
    contents: "", weight_kg: "", size_note: "", declared_value_inr: "",
  });
  const [errors, setErrors] = useState({});
  const [quotes, setQuotes] = useState(null);
  const [quotedFor, setQuotedFor] = useState("");   // "pin|grams" the shown prices are for
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [service, setService] = useState("speed_post_parcel");
  const [agreed, setAgreed] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [payError, setPayError] = useState("");

  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  // Prefill the sender from the account and the last application.
  useEffect(() => {
    if (!user) return;
    setF((x) => ({ ...x, sender_name: x.sender_name || user.full_name || "" }));
    backend.entities.Application.filter({ created_by_id: user.id }, "-created_date", 1)
      .then((rows) => {
        const last = rows?.[0];
        if (last) setF((x) => ({ ...x, sender_name: x.sender_name || last.customer_name || "", sender_phone: x.sender_phone || digits10(last.customer_mobile) }));
      })
      .catch(() => {});
  }, [user]);

  const chooseAddress = (a) => {
    setAddressId(a?.id || (a ? "once" : null));
    setF((x) => ({ ...x, sender_address: a ? formatAddressFull(a) : "", sender_pin: a?.pin || "" }));
    setErrors((e) => ({ ...e, sender_address: undefined }));
  };

  const grams = Math.round(Number(f.weight_kg) * 1000);

  const validate = () => {
    const e = {};
    if (f.sender_name.trim().length < 2) e.sender_name = "Enter your name";
    if (digits10(f.sender_phone).length !== 10) e.sender_phone = "Enter a 10-digit mobile number";
    if (f.sender_address.trim().length < 3) e.sender_address = "Choose or add your address";
    if (f.receiver_name.trim().length < 2) e.receiver_name = "Enter the receiver's name";
    if (digits10(f.receiver_phone).length !== 10) e.receiver_phone = "Enter a 10-digit mobile number";
    if (f.receiver_address.trim().length < 3) e.receiver_address = "Enter the full address";
    if (!PIN_RE.test(f.receiver_pin)) e.receiver_pin = "Enter a valid 6-digit PIN code";
    if (f.contents.trim().length < 2) e.contents = "Tell us what is inside";
    if (!(grams >= 1 && grams <= 35000)) e.weight_kg = "Enter a weight up to 35 kg";
    setErrors(e);
    return !Object.keys(e).length;
  };

  const key = `${f.receiver_pin}|${grams}`;
  const getPrice = async () => {
    const e = {};
    if (!PIN_RE.test(f.receiver_pin)) e.receiver_pin = "Enter a valid 6-digit PIN code";
    if (!(grams >= 1 && grams <= 35000)) e.weight_kg = "Enter a weight up to 35 kg";
    setErrors((x) => ({ ...x, ...e }));
    if (Object.keys(e).length) return false;
    if (quotes && quotedFor === key) return true;
    setQuoting(true); setQuotes(null); setQuoteError("");
    try {
      const qs = await Promise.all(
        Object.keys(SERVICES).map((sv) => shipmentsApi({ action: "quote", service: sv, to_pin: f.receiver_pin, weight_g: grams }))
      );
      setQuotes(Object.fromEntries(qs.map((qq) => [qq.service, qq])));
      setQuotedFor(key);
      return true;
    } catch (err) {
      setQuoteError(err.message);
      return false;
    } finally {
      setQuoting(false);
    }
  };
  const toDetails = () => { if (quotes && quotedFor === key) { setStep(2); window.scrollTo(0, 0); } else getPrice(); };
  const toPay = async () => {
    if (!validate()) return;
    if (await getPrice()) { setStep(3); window.scrollTo(0, 0); }   // prices again if the PIN or weight changed
  };

  const q = quotes?.[service];

  const pay = async () => {
    if (!agreed || !q) return;
    setPaying(true);
    setPayError("");
    try {
      const checkout = await shipmentsApi({
        action: "create", service, weight_g: grams, agreed: true,
        sender_name: f.sender_name, sender_phone: digits10(f.sender_phone), sender_address: f.sender_address, sender_pin: f.sender_pin || "509001",
        receiver_name: f.receiver_name, receiver_phone: digits10(f.receiver_phone), receiver_address: f.receiver_address, receiver_pin: f.receiver_pin,
        contents: f.contents, size_note: f.size_note, declared_value_inr: Number(f.declared_value_inr) || 0,
      });
      const paid = await payAndVerify(checkout, { description: `${SERVICES[service].label} · ${checkout.reference}`, onConfirming: setConfirming });
      // Paid or not, the booking exists: its page shows the state and a pay button if needed.
      navigate(`/shipments/${checkout.shipment_id}${paid ? "?new=1" : ""}`, { replace: true });
    } catch (e) {
      setPayError(e.message);
    } finally {
      setPaying(false);
    }
  };

  const progressBar = useMemo(
    () => (
      <div className="mb-4 flex items-center gap-2" aria-label={`Step ${step} of 3`}>
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = n < step;
          const cur = n === step;
          return (
            <React.Fragment key={label}>
              {i > 0 && <span className="h-0.5 flex-1 rounded bg-border" />}
              <span className="flex items-center gap-1.5">
                <span className={`flex h-6 w-6 items-center justify-center rounded-full border-[1.5px] text-xs font-bold ${done || cur ? "border-navy bg-navy text-white" : "border-border bg-white text-muted-foreground"}`}>
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n}
                </span>
                <span className={`text-xs ${cur ? "font-bold text-foreground" : "text-muted-foreground"}`}>{label}</span>
              </span>
            </React.Fragment>
          );
        })}
      </div>
    ),
    [step]
  );

  return (
    <div className="min-h-screen bg-secondary/40">
      <PaymentProcessing open={confirming} />
      <Header back={step > 1 ? () => setStep(step - 1) : true} title="Send a parcel" subtitle="Anywhere in India · book and pay online" />
      <main className="mx-auto max-w-xl px-4 pb-40 pt-4">
        {progressBar}

        {step === 2 && (
          <div className="space-y-3">
            <section className="space-y-3 rounded-2xl border border-border bg-white p-4 shadow-card">
              <h2 className="font-heading text-sm font-bold text-navy">From (you)</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Your name" error={errors.sender_name}><input className={inputCls(errors.sender_name)} value={f.sender_name} onChange={(e) => set("sender_name", e.target.value)} autoComplete="name" /></Field>
                <Field label="Your mobile" error={errors.sender_phone}><input className={inputCls(errors.sender_phone)} value={f.sender_phone} onChange={(e) => set("sender_phone", e.target.value)} inputMode="numeric" autoComplete="tel" /></Field>
              </div>
              <div>
                <span className="mb-1 block text-xs font-semibold text-foreground">Your address</span>
                <AddressPicker selectedId={addressId} onSelect={chooseAddress} />
                {errors.sender_address && <p className="mt-1 text-[11px] font-medium text-red-600">{errors.sender_address}</p>}
              </div>
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-white p-4 shadow-card">
              <h2 className="font-heading text-sm font-bold text-navy">To (receiver)</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Receiver's name" error={errors.receiver_name}><input className={inputCls(errors.receiver_name)} value={f.receiver_name} onChange={(e) => set("receiver_name", e.target.value)} /></Field>
                <Field label="Receiver's mobile" error={errors.receiver_phone}><input className={inputCls(errors.receiver_phone)} value={f.receiver_phone} onChange={(e) => set("receiver_phone", e.target.value)} inputMode="numeric" /></Field>
              </div>
              <Field label="Full address" error={errors.receiver_address} hint="House no., street, area, city">
                <textarea rows={2} className={inputCls(errors.receiver_address)} value={f.receiver_address} onChange={(e) => set("receiver_address", e.target.value)} />
              </Field>
              <Field label="PIN code" error={errors.receiver_pin}><input className={inputCls(errors.receiver_pin)} value={f.receiver_pin} onChange={(e) => set("receiver_pin", e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" /></Field>
            </section>

            <section className="space-y-3 rounded-2xl border border-border bg-white p-4 shadow-card">
              <h2 className="font-heading text-sm font-bold text-navy">Parcel</h2>
              <Field label="What is inside?" error={errors.contents}><input className={inputCls(errors.contents)} value={f.contents} onChange={(e) => set("contents", e.target.value)} placeholder="e.g. books, clothes, certificates" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Approx. weight (kg)" error={errors.weight_kg}><input className={inputCls(errors.weight_kg)} value={f.weight_kg} onChange={(e) => set("weight_kg", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="1.0" /></Field>
                <Field label="Size (optional)"><input className={inputCls()} value={f.size_note} onChange={(e) => set("size_note", e.target.value)} placeholder="30 × 20 × 10 cm" /></Field>
              </div>
              <Field label="Declared value ₹ (optional)"><input className={inputCls()} value={f.declared_value_inr} onChange={(e) => set("declared_value_inr", e.target.value.replace(/\D/g, ""))} inputMode="numeric" /></Field>
              <p className="flex gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 h-4 w-4 shrink-0" /> We weigh it again when you hand it over. If it is heavier, you pay the difference before we send it; if lighter, we refund it.
              </p>
            </section>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <section className="space-y-3 rounded-2xl border border-border bg-white p-4 shadow-card">
              <h2 className="font-heading text-[16px] font-extrabold text-navy">Get a price</h2>
              <Field label="From">
                <div className="flex items-center gap-2 rounded-xl border border-input bg-secondary/50 px-3.5 py-3 text-[15px] text-muted-foreground"><MapPin className="h-4 w-4" />509001 · Mahabubnagar</div>
              </Field>
              <Field label="To PIN code *" error={errors.receiver_pin}>
                <input className={inputCls(errors.receiver_pin)} value={f.receiver_pin} onChange={(e) => set("receiver_pin", e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="6-digit PIN" />
              </Field>
              <Field label="Weight (kg) *" error={errors.weight_kg} hint="Your best guess. We weigh it again when you hand it over.">
                <input className={inputCls(errors.weight_kg)} value={f.weight_kg} onChange={(e) => set("weight_kg", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="e.g. 0.25" />
              </Field>
            </section>

            {quoteError && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{quoteError}</div>}
            {quoting && <SearchingLoader query="the best price" />}
            {quotes && quotedFor === key && (
              <>
                <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
                  <MapPin className="h-4 w-4" /> Mahabubnagar → PIN {f.receiver_pin} · {ZONES[Object.values(quotes)[0].zone]} · {f.weight_kg} kg
                </p>
                {Object.entries(SERVICES).map(([k, sv]) => {
                  const qq = quotes[k];
                  const sel = k === service;
                  return (
                    <label key={k} className={`flex cursor-pointer gap-3 rounded-2xl border-[1.5px] p-4 ${sel ? "border-gold bg-amber-50/40" : "border-border bg-white"}`}>
                      <input type="radio" name="svc" checked={sel} onChange={() => setService(k)} className="mt-1 h-4 w-4 accent-[#0B1F4B]" />
                      <span className="flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-heading text-[15px] font-bold">{sv.label}</span>
                          <span className="font-heading text-lg font-extrabold text-navy">{inr(qq.total_inr)}</span>
                        </span>
                        <span className="mt-1 inline-block rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">{sv.tag}</span>
                        <span className="mt-1.5 block text-xs text-muted-foreground">Postage {inr(qq.postage_inr)} + DocuFast fee {inr(qq.fee_inr)} · {sv.carrier}</span>
                      </span>
                    </label>
                  );
                })}
                <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
                  Postage is India Post's published retail tariff{q ? ` (effective ${new Date(q.rates_effective_from).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })})` : ""}. GST on postage, if any, is charged by India Post. Delivery times are India Post's estimates, not promises.
                </p>
              </>
            )}

            <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-white px-4 py-3 shadow-card">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#9A5B00]" />
              <p className="text-[12.5px] leading-relaxed text-navy"><b>Drop it at the DocuFast office</b>, B.K. Reddy Colony, Mahabubnagar. Pickup from home is coming soon.</p>
            </div>
            <p className="pt-1 text-center"><Link to="/orders?type=shipment" className="text-[13px] font-bold text-navy underline">Track a parcel</Link></p>
          </div>
        )}

        {step === 3 && q && (
          <div className="space-y-3">
            <h2 className="px-1 font-heading text-sm font-bold">How will we get it?</h2>
            <label className="flex items-center gap-3 rounded-2xl border-[1.5px] border-gold bg-amber-50/40 p-3">
              <input type="radio" checked readOnly className="h-4 w-4 accent-[#0B1F4B]" />
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800"><Store className="h-5 w-5" /></span>
              <span className="flex-1"><span className="block text-sm font-bold">Drop at DocuFast office</span><span className="block text-xs text-muted-foreground">B.K. Reddy Colony, Mahabubnagar</span></span>
            </label>
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3 opacity-60">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground"><HomeIcon className="h-5 w-5" /></span>
              <span className="flex-1"><span className="block text-sm font-bold">Pickup from my home</span><span className="block text-xs text-muted-foreground">Coming soon</span></span>
            </div>

            <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
              <h2 className="mb-1 font-heading text-sm font-bold">Price details</h2>
              <div className="flex justify-between gap-3 py-1.5 text-sm"><span>India Post postage<span className="block text-[11px] text-muted-foreground">{SERVICES[service].carrier.replace("via ", "")} · {ZONES[q.zone]} · up to {q.slab_g >= 1000 ? `${q.slab_g / 1000} kg` : `${q.slab_g} g`}</span></span><span className="font-semibold">{inr(q.postage_inr)}</span></div>
              <div className="flex justify-between gap-3 py-1.5 text-sm text-muted-foreground"><span>GST on postage</span><span>as India Post charges</span></div>
              <div className="flex justify-between gap-3 py-1.5 text-sm"><span>DocuFast fee<span className="block text-[11px] text-muted-foreground">check, pack, send and track</span></span><span className="font-semibold">{inr(DELIVERY_FEE)}</span></div>
              <div className="my-1.5 h-px bg-border" />
              <div className="flex justify-between font-heading text-base font-extrabold text-navy"><span>You pay now</span><span>{inr(q.total_inr)}</span></div>
            </section>

            <label className="flex items-start gap-2.5 px-1 text-[12.5px] leading-relaxed">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#0B1F4B]" />
              <span>My parcel has no cash, jewellery, liquids, batteries or dangerous goods, and I agree to the <Link to="/terms" className="font-semibold text-gold">delivery terms</Link>.</span>
            </label>
            <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
              DocuFast books your item with India Post and is not India Post itself. Loss or delay is compensated under India Post rules.
            </p>
            {payError && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{payError}</p>}
          </div>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3">
        <div className="mx-auto max-w-xl">
          {step === 1 && (
            <>
              {quotes && quotedFor === key && q && <div className="mb-2 flex items-baseline justify-between text-sm"><span className="text-muted-foreground">{SERVICES[service].label} · {f.weight_kg} kg</span><span className="font-heading text-lg font-extrabold text-navy">{inr(q.total_inr)}</span></div>}
              <button disabled={quoting} onClick={toDetails} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-navy text-[15px] font-bold text-white disabled:opacity-60">
                {quoting ? <ButtonLoader>Getting prices…</ButtonLoader> : quotes && quotedFor === key ? "Continue" : "See price"}
              </button>
            </>
          )}
          {step === 2 && (
            <button onClick={toPay} disabled={quoting} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-navy text-[15px] font-bold text-white disabled:opacity-60">
              <Box className="h-4 w-4" /> Continue to pay
            </button>
          )}
          {step === 3 && (
            <>
              <button disabled={!agreed || paying} onClick={pay} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold text-sm font-bold text-navy disabled:opacity-50">
                {paying ? <ButtonLoader>Opening payment…</ButtonLoader> : <><Lock className="h-4 w-4" /> Pay {inr(q?.total_inr)} securely</>}
              </button>
              <p className="mt-1.5 text-center text-[11px] text-muted-foreground">UPI, cards, net banking · Secured by Razorpay · {OFFICE.split(",")[0]}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
