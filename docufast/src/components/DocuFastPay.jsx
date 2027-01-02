// DocuFast Pay: our own checkout sheet for UPI payments straight into the DocuFast bank account.
// It works like a payment gateway's checkout: choose a UPI app -> pay there -> come back -> a tick.
// The server confirms the payment from the bank's credit e-mail (api/_lib/upi.js). What the customer's
// side adds here are clues for that match: which app they chose, the UPI reference the UPI app reports
// back (DocuFast Android app 2.7+), an optional "paying from someone else's account" name, and, if it
// takes long, the last 4 digits of the UPI reference they type.
import React, { useEffect, useRef, useState } from "react";
import { X, ChevronRight, QrCode, CreditCard, UserRound, Clock, Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { DocSpinner } from "@/components/loaders";
import { onNative } from "@/lib/native";

// UPI apps: our key, name, Android package, and the link that opens that app from a browser.
const APPS = [
  { key: "gpay", name: "GPay", pkg: "com.google.android.apps.nbu.paisa.user", scheme: "tez://upi/pay", color: "#1a73e8" },
  { key: "phonepe", name: "PhonePe", pkg: "com.phonepe.app", scheme: "phonepe://pay", color: "#5f259f" },
  { key: "paytm", name: "Paytm", pkg: "net.one97.paytm", scheme: "paytmmp://pay", color: "#00b9f1" },
  { key: "bhim", name: "BHIM", pkg: "in.org.npci.upiapp", scheme: "upi://pay", color: "#f47c20" },
  { key: "amazonpay", name: "Amazon Pay", pkg: "in.amazon.mShop.android.shopping", scheme: "upi://pay", color: "#232f3e" },
  { key: "cred", name: "CRED", pkg: "com.dreamplug.androidapp", scheme: "upi://pay", color: "#111" },
];
const native = () => { try { return typeof window.DFNative?.payUpi === "function" ? window.DFNative : null; } catch { return null; } };
const isPhone = () => /Android|iPhone|iPad/i.test(navigator.userAgent || "");
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function appsOnPhone() {
  const n = native();
  if (n && typeof n.upiApps === "function") {
    try {
      const list = JSON.parse(n.upiApps() || "[]");
      const known = APPS.filter((a) => list.some((x) => x.pkg === a.pkg));
      const others = list.filter((x) => !APPS.some((a) => a.pkg === x.pkg)).slice(0, 4)
        .map((x) => ({ key: "other", name: String(x.name || "UPI app").slice(0, 14), pkg: x.pkg, scheme: "upi://pay", color: "#0B2A5B" }));
      const withIcon = (a) => { const i = list.find((x) => x.pkg === a.pkg)?.icon; return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(i || "") ? { ...a, icon: i } : a; };
      if (known.length || others.length) return [...known, ...others].map(withIcon);
    } catch { /* older app: show the usual ones */ }
  }
  return isPhone() ? APPS.slice(0, 3) : [];
}

export default function DocuFastPay({ open, onClose, amount, service, reference, paid, utr, post, refresh, onCard }) {
  const [step, setStep] = useState("choose");     // choose | waiting | done
  const [info, setInfo] = useState(null);          // { upi_id, payee, amount, expires_at, note }
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [payer, setPayer] = useState("");
  const [askPayer, setAskPayer] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [startedAt, setStartedAt] = useState(0);
  const [claim, setClaim] = useState("");
  const [claimMsg, setClaimMsg] = useState("");
  const apps = useRef([]);
  if (open && !apps.current.length) apps.current = appsOnPhone();

  useEffect(() => { if (paid && open && step !== "done") setStep("done"); }, [paid, open, step]);
  useEffect(() => { if (!open) { setStep((s) => (s === "done" ? s : "choose")); setError(""); setShowQr(false); } }, [open]);

  // Waiting: tick the timer and look for the confirmation every 4 seconds (and on coming back).
  useEffect(() => {
    if (!open || step !== "waiting") return undefined;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 4000);
    const back = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(tick); clearInterval(poll); document.removeEventListener("visibilitychange", back); };
  }, [open, step, refresh]);

  // DocuFast app 2.7+: the UPI app's answer, with its UPI reference.
  useEffect(() => onNative(async (m) => {
    if (m.type !== "upi" || m.id !== "dfpay") return;
    if (/fail|declin/.test(String(m.status || ""))) { setError("The UPI app says the payment did not go through. You can try again."); return; }
    if (m.ref) { try { const r = await post({ method: "upi-result", ref: m.ref, status: m.status }); if (r.paid) refresh(); } catch { /* the e-mail still confirms it */ } }
    refresh();
  }), [post, refresh]);

  // Merchant UPI IDs need the merchant code (mc) and the QR's reference (tr), or UPI apps refuse the payment.
  const link = (i, scheme = "upi://pay") => `${scheme}?pa=${encodeURIComponent(i.upi_id)}&pn=${encodeURIComponent(i.payee)}`
    + (i.mc ? `&mc=${i.mc}` : "") + (i.tr ? `&tr=${encodeURIComponent(i.tr)}` : "")
    + `&am=${i.amount}&cu=INR&tn=${encodeURIComponent(i.note)}`;

  const start = async (app) => {
    setError(""); setBusy(app.key === "qr" ? "qr" : app.pkg || app.key);
    try {
      const r = await post({ method: "upi", app: app.key, payer_name: askPayer ? payer : "" });
      setInfo(r); setStartedAt(Date.now()); setNow(Date.now()); setStep("waiting");
      if (app.key === "qr") { setShowQr(true); return; }
      const n = native();
      if (n) n.payUpi(link(r), app.pkg || "", "dfpay");
      else window.location.href = link(r, app.scheme);
    } catch (e) {
      setError(e.message || "Could not start the payment. Please try again.");
    } finally { setBusy(""); }
  };

  const sendClaim = async () => {
    setClaimMsg(""); setBusy("claim");
    try {
      const r = await post({ method: "upi-claim", last4: claim });
      if (r.paid) refresh();
      else setClaimMsg("Thanks. We'll confirm it as soon as the bank's message reaches us (usually a minute or two).");
    } catch (e) { setClaimMsg(e.message || "Could not check that. Please try again."); }
    finally { setBusy(""); }
  };

  if (!open) return null;
  const shown = info?.amount || Number(amount).toFixed(2);
  const left = info ? Math.max(0, Math.round((Date.parse(info.expires_at) - now) / 1000)) : 0;
  const waitedLong = now - startedAt > 90e3;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 sm:items-center" role="dialog" aria-modal="true" aria-label="DocuFast Pay">
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white text-slate-900 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center gap-3 bg-navy px-4 py-3.5 text-white">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-white p-1"><img src="/logo-icon.png" alt="" className="h-full w-full object-contain" /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">DocuFast India</p>
            <p className="truncate text-[11px] text-white/70">{step === "done" ? "Payment successful" : step === "waiting" ? "Waiting for payment" : service}</p>
          </div>
          <div className="text-right">
            <p className="font-heading text-lg font-extrabold text-gold tabular-nums">₹{shown}</p>
            <p className="text-[10px] text-white/60">{reference}</p>
          </div>
          {step !== "done" && (
            <button onClick={onClose} aria-label="Close" className="-mr-1 ml-1 grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-3 pt-4">
          {step === "choose" && (
            <>
              {apps.current.length > 0 && (
                <>
                  <p className="text-[11px] font-bold text-slate-500">PAY USING UPI APP</p>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {apps.current.map((a) => (
                      <button key={a.pkg || a.key} onClick={() => start(a)} disabled={!!busy}
                        className="flex flex-col items-center gap-1 rounded-xl p-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                        {a.icon && busy !== (a.pkg || a.key) ? (
                          <img src={a.icon} alt="" className="h-11 w-11 rounded-xl" />
                        ) : (
                          <span className="grid h-11 w-11 place-items-center rounded-xl text-sm font-extrabold text-white" style={{ background: a.color }}>
                            {busy === (a.pkg || a.key) ? <DocSpinner className="h-4 w-4" /> : a.name[0]}
                          </span>
                        )}
                        <span className="w-full truncate text-center">{a.name}</span>
                      </button>
                    ))}
                    {!native() && (
                      <button onClick={() => start({ key: "other", scheme: "upi://pay" })} disabled={!!busy}
                        className="flex flex-col items-center gap-1 rounded-xl p-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                        <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-lg font-bold text-slate-600">+</span>Other
                      </button>
                    )}
                  </div>
                </>
              )}
              <p className="mt-4 text-[11px] font-bold text-slate-500">MORE WAYS</p>
              <button onClick={() => start({ key: "qr" })} disabled={!!busy}
                className="mt-2 flex w-full items-center gap-3 rounded-xl border border-slate-200 px-3 py-3 text-left text-sm font-semibold hover:bg-slate-50">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100">{busy === "qr" ? <DocSpinner className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}</span>
                Scan UPI QR {apps.current.length ? "from another phone" : "with your phone"}<ChevronRight className="ml-auto h-4 w-4 text-slate-400" />
              </button>
              {onCard && (
                <button onClick={onCard} className="mt-2 flex w-full items-center gap-3 rounded-xl border border-slate-200 px-3 py-3 text-left text-sm font-semibold hover:bg-slate-50">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100"><CreditCard className="h-4 w-4" /></span>
                  Card / Net banking<ChevronRight className="ml-auto h-4 w-4 text-slate-400" />
                </button>
              )}
              {!askPayer ? (
                <button onClick={() => setAskPayer(true)} className="mt-3 flex items-center gap-1.5 text-[12px] font-semibold text-slate-500 underline">
                  <UserRound className="h-3.5 w-3.5" /> Paying from someone else's bank account?
                </button>
              ) : (
                <label className="mt-3 block text-[12px] font-semibold text-slate-600">
                  Name on that bank account
                  <input id="dfpay-payer" value={payer} onChange={(e) => setPayer(e.target.value)} maxLength={60} autoComplete="off"
                    placeholder="As shown in the bank" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-normal outline-none focus:border-navy" />
                  <span className="mt-1 block text-[11px] font-normal text-slate-500">Helps us recognise the payment faster.</span>
                </label>
              )}
              {error && <p className="mt-3 text-[12px] font-medium text-red-600">{error}</p>}
            </>
          )}

          {step === "waiting" && info && (
            <div className="text-center">
              {!showQr ? (
                <>
                  <div className="mx-auto mt-1 h-14 w-14 animate-spin rounded-full border-[5px] border-slate-200 border-t-gold" />
                  <p className="mt-3 text-[15px] font-bold">Complete the payment in your UPI app</p>
                  <p className="mt-1 text-[12px] text-slate-500">Pay ₹{info.amount} to {info.payee}. This screen updates by itself.</p>
                </>
              ) : (
                <>
                  <p className="text-[13px] font-semibold">Scan with any UPI app</p>
                  <div className="mx-auto mt-2 w-fit rounded-xl border border-slate-200 p-2">
                    <QRCodeSVG value={link(info)} size={176} level="M" marginSize={1} role="img" aria-label={`UPI QR for ₹${info.amount}`} />
                  </div>
                  <p className="mt-1 font-mono text-[12px] font-semibold text-navy">{info.upi_id}</p>
                  <p className="mt-2 flex items-center justify-center gap-2 text-[12px] font-semibold text-navy"><DocSpinner className="h-3.5 w-3.5" /> Waiting for your payment…</p>
                </>
              )}
              {left > 0 ? (
                <p className="mt-3 inline-flex items-center gap-1 font-heading text-2xl font-extrabold tabular-nums text-navy"><Clock className="h-4 w-4" />{mmss(left)}</p>
              ) : (
                <p className="mt-3 text-[12px] text-slate-600">Time's up. If you already paid, it is still confirmed by itself; otherwise start again.</p>
              )}
              {!showQr && (
                <button onClick={() => setShowQr(true)} className="mx-auto mt-3 block rounded-xl border border-slate-200 px-4 py-2 text-[12px] font-semibold">UPI app didn't open? Show QR</button>
              )}
              {error && <p className="mt-3 text-[12px] font-medium text-red-600">{error}</p>}
              {waitedLong && (
                <div className="mt-4 rounded-xl bg-slate-50 p-3 text-left">
                  <p className="text-[12px] font-semibold">Already paid?</p>
                  <p className="text-[11px] text-slate-500">Enter the last 4 digits of the UPI reference / UTR number from your UPI app.</p>
                  <div className="mt-2 flex gap-2">
                    <input id="dfpay-claim" inputMode="numeric" maxLength={4} value={claim} onChange={(e) => setClaim(e.target.value.replace(/\D/g, ""))}
                      placeholder="1234" className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-center text-base tracking-widest outline-none focus:border-navy" />
                    <button onClick={sendClaim} disabled={claim.length !== 4 || busy === "claim"} className="flex-1 rounded-xl bg-navy px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {busy === "claim" ? "Checking…" : "Check"}
                    </button>
                  </div>
                  {claimMsg && <p className="mt-2 text-[11px] text-slate-600">{claimMsg}</p>}
                </div>
              )}
              <button onClick={() => { setStep("choose"); setShowQr(false); setError(""); }} className="mx-auto mt-3 block text-[12px] font-semibold text-slate-500 underline">Choose another way</button>
            </div>
          )}

          {step === "done" && (
            <div className="text-center">
              <div className="mx-auto mt-2 grid h-16 w-16 place-items-center rounded-full bg-emerald-600 text-white"><Check className="h-9 w-9" strokeWidth={3} /></div>
              <p className="mt-3 text-[16px] font-bold">₹{shown} paid</p>
              <div className="mt-3 space-y-1.5 text-left text-[12px]">
                {utr && <p className="flex justify-between border-b border-dashed border-slate-200 pb-1.5"><span className="text-slate-500">UPI reference</span><b className="font-mono">{utr}</b></p>}
                <p className="flex justify-between border-b border-dashed border-slate-200 pb-1.5"><span className="text-slate-500">Order</span><b>{reference}</b></p>
              </div>
              <button onClick={onClose} className="mt-4 w-full rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white">Continue</button>
            </div>
          )}
        </div>
        <p className="border-t border-slate-100 py-2 text-center text-[10.5px] text-slate-400">Secured by <b className="text-navy">DocuFast Pay</b> · paid directly to DocuFast's bank</p>
      </div>
    </div>
  );
}
