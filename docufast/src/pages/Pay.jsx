import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Check, Phone, Globe, ShieldCheck, Lock, Smartphone } from "lucide-react";
import DocuFastPay from "@/components/DocuFastPay";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { QRCodeSVG } from "qrcode.react";
import PaymentProofForm from "@/components/PaymentProofForm";
import { backend } from "@/api/backend";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { DocSpinner, PaymentProcessing } from "@/components/loaders";
import { playTone } from "@/lib/sounds";
import { closePayWindow } from "@/lib/native";

const UPI_ID = "paytm.s2sk0dc@pty";
const PAYEE_NAME = "Mr SYED FAYAZ ALI";

// Loads Razorpay Checkout once, on demand.
function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window. Check your internet connection."));
    document.body.appendChild(s);
  });
}

async function authedPost(url, body) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

export default function Pay() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [application, setApplication] = useState(null);
  const [payment, setPayment] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [proofSubmitted, setProofSubmitted] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [payError, setPayError] = useState("");
  const [payNote, setPayNote] = useState("");
  const [showManual, setShowManual] = useState(false);
  // DocuFast Pay (UPI straight to our bank, confirmed from the bank's credit e-mail)
  const [dfpay, setDfpay] = useState(false);
  // Off until the server says DocuFast Pay is set up (UPI ID + bank account), so the page stays as before.
  const [upiOff, setUpiOff] = useState(true);
  const [showCard, setShowCard] = useState(false);

  const loadData = React.useCallback(() => {
    if (!user) return Promise.resolve();
    // Pay for the application in the link (?app=...), otherwise the most recent one.
    const wanted = new URLSearchParams(window.location.search).get("app");
    const query = wanted ? { created_by_id: user.id, id: wanted } : { created_by_id: user.id };
    return backend.entities.Application.filter(query, "-created_date", 1)
      .then((rows) => {
        const app = (Array.isArray(rows) ? rows[0] : rows?.items?.[0]) || null;
        setApplication(app);
        if (!app) return;
        return backend.entities.Payment.filter({ application_id: app.id }, "-created_date", 1).then((p) => {
          const pay = (Array.isArray(p) ? p[0] : p?.items?.[0]) || null;
          setPayment(pay);
        });
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const dfpayPost = React.useCallback(async (body) => {
    try { return await authedPost("/api/create-order", { application_id: application?.id, ...body }); }
    catch (e) { if (/not available/i.test(e.message || "")) { setUpiOff(true); setDfpay(false); } throw e; }
  }, [application?.id]);
  useEffect(() => {
    if (!application?.id) return;
    authedPost("/api/create-order", { application_id: application.id, method: "upi-check" })
      .then((r) => setUpiOff(!r?.on)).catch(() => setUpiOff(true));
  }, [application?.id]);
  const dfpayRefresh = React.useCallback(() => { loadData(); }, [loadData]);
  const [wasPaid, setWasPaid] = useState(null);
  useEffect(() => {
    const p = payment?.status === "Paid";
    if (wasPaid === false && p && dfpay) playTone("payment-done");
    if (payment) setWasPaid(p);
  }, [payment, wasPaid, dfpay]);

  // Online payment (Razorpay): UPI, cards, net banking, wallets.
  const payOnline = async () => {
    if (!application) return;
    setPayError("");
    setPayNote("");
    setPaying(true);
    let orderId = null;
    try {
      const order = await authedPost("/api/create-order", { application_id: application.id });
      orderId = order.order_id;
      await loadRazorpayScript();

      // Resolves when checkout succeeds or is closed; the server is the only source of truth either way.
      const outcome = await new Promise((resolve) => {
        const rzp = new window.Razorpay({
          key: order.key_id,
          order_id: order.order_id,
          webview_intent: true,   // show UPI apps (GPay, PhonePe…) inside the DocuFast app
          amount: order.amount,
          currency: order.currency,
          name: "DocuFast India",
          description: `${application.service_name || "Service"} · ${application.reference || ""}`.trim(),
          prefill: order.prefill,
          theme: { color: "#0B1F4B" },
          handler: (resp) => { closePayWindow(); resolve({ ok: true, resp }); },
          modal: { ondismiss: () => resolve({ ok: false }) },
        });
        rzp.on("payment.failed", (r) => {
          setPayError(r?.error?.description || "Payment failed. You can try again.");
          setShowManual(true); // offer the UPI QR straight away (also covers a gateway that refuses this website)
        });
        rzp.open();
      });

      if (outcome.ok) {
        await confirmPayment(orderId, outcome.resp);
      } else {
        // Closed without paying (or paid but the callback was lost) – ask the server anyway.
        await confirmPayment(orderId, null, { quiet: true });
      }
    } catch (e) {
      setPayError(e.message || "Could not start payment");
      // If the gateway itself is down/misconfigured, surface the manual option.
      if (!orderId) setShowManual(true);
    } finally {
      setPaying(false);
    }
  };

  // Ask the server to confirm with Razorpay, then refresh. Retries briefly in case the bank is slow.
  const confirmPayment = async (orderId, resp, { quiet = false } = {}) => {
    if (!quiet) setConfirming(true);
    try {
      await confirmPaymentInner(orderId, resp, { quiet });
    } finally {
      setConfirming(false);
    }
  };
  const confirmPaymentInner = async (orderId, resp, { quiet = false } = {}) => {
    const body = { order_id: orderId };
    if (resp) {
      body.payment_id = resp.razorpay_payment_id;
      body.signature = resp.razorpay_signature;
    }
    for (let i = 0; i < 4; i += 1) {
      try {
        await authedPost("/api/verify-payment", body);
        setPayError("");
        playTone("payment-done");
        await loadData();
        return;
      } catch (e) {
        if (quiet) break; // dismissed checkout: "not paid" is the expected answer
        if (i === 3) {
          setPayNote("If money was deducted, we'll confirm it automatically within a few minutes. You can also check Payment History.");
        } else {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }
    await loadData();
  };

  const copyUpi = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const amount = Number(application?.total) || 0;
  // UPI payment link: scanning it opens the UPI app with payee, amount and reference already filled in.
  const upiLink =
    `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(PAYEE_NAME)}&cu=INR` +
    (amount > 0 ? `&am=${amount.toFixed(2)}` : "") +
    (application?.reference ? `&tn=${encodeURIComponent(application.reference)}` : "");
  const paid = payment?.status === "Paid";
  const proofAlreadySubmitted = !!payment?.utr;

  const submitProof = async (fileUri, utr) => {
    if (!payment) return;
    setSubmitting(true);
    try {
      await backend.entities.Payment.update(payment.id, {
        payment_proof_uri: fileUri,
        utr,
      });
      setProofSubmitted(true);
    } catch {
      setSubmitting(false);
    }
  };

  // Paid: this is the confirmation screen of the whole application.
  if (paid && !dfpay) {   // DocuFast Pay shows its own tick first
    return (
      <div className="min-h-screen bg-secondary/40">
        <Header back="/orders" title="Payment received" />
        <main className="mx-auto max-w-md px-4 pb-24 pt-4">
          <div className="rounded-2xl border border-border bg-white p-6 text-center shadow-card">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h1 className="mt-3 font-heading text-lg font-bold text-navy">Payment received — application submitted</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {application?.service_name || "Your service"} · ₹{amount}
            </p>
            {application?.reference && (
              <p className="mt-3 inline-block rounded-lg bg-secondary px-3 py-1.5 font-mono text-xs font-semibold text-navy">
                {application.reference}
              </p>
            )}

            <div className="mt-5 rounded-xl bg-secondary/60 p-4 text-left">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">What happens next</p>
              <ol className="mt-2 space-y-2 text-sm text-foreground">
                <li className="flex gap-2"><span className="font-bold text-gold">1.</span> Our team checks your details and documents.</li>
                <li className="flex gap-2"><span className="font-bold text-gold">2.</span> If anything is missing we mark it “Action Required” and tell you what to fix.</li>
                <li className="flex gap-2"><span className="font-bold text-gold">3.</span> We process your application and update the status here until it is completed.</li>
              </ol>
            </div>

            <button
              onClick={() => navigate(application ? `/applications/${application.id}` : "/applications")}
              className="mt-5 w-full rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white"
            >
              Track my application
            </button>
            {application && (
              <button
                onClick={() => navigate(`/receipt/${application.id}`)}
                className="mt-2 w-full rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground"
              >
                View / print receipt
              </button>
            )}
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary/40">
      <PaymentProcessing open={confirming} />
      <Header title="Pay" />
      <main className="mx-auto max-w-md px-4 pb-24 pt-4">
        {proofSubmitted || proofAlreadySubmitted ? (
          <div className="rounded-2xl border border-border bg-white p-6 text-center shadow-card">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h1 className="mt-3 font-heading text-lg font-bold text-navy">Proof Submitted</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your payment proof is under verification. We'll update your application status once it's confirmed — usually within a few hours.
            </p>
            <button
              onClick={() => navigate("/applications")}
              className="mt-4 w-full rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white"
            >
              View My Applications
            </button>
          </div>
        ) : (
          <>
            <div className="mb-4 rounded-2xl border border-border bg-white p-5 shadow-card">
              {!application ? (
                <p className="text-center text-sm text-muted-foreground">
                  No application found. Please request a service first.
                </p>
              ) : amount <= 0 ? (
                <p className="text-center text-sm text-muted-foreground">
                  There is nothing to pay for this application.
                </p>
              ) : (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pay online</p>
                <p className="mt-1 font-heading text-3xl font-bold text-navy">₹{amount}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {application.service_name} · {application.reference}
                </p>
                {!upiOff && (
                  <button onClick={() => setDfpay(true)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-3 text-sm font-bold text-navy">
                    <Smartphone className="h-4 w-4" /> Pay ₹{amount} with UPI
                  </button>
                )}
                {(upiOff || showCard) && (
                  <button
                    onClick={payOnline}
                    disabled={paying}
                    className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60 ${upiOff ? "bg-gold text-navy" : "border border-border bg-white text-navy"}`}
                  >
                    {paying ? (<><DocSpinner className="h-4 w-4" /> Processing…</>) : (<><Lock className="h-4 w-4" /> {upiOff ? `Pay ₹${amount} securely` : `Pay ₹${amount} by card, net banking or wallet`}</>)}
                  </button>
                )}
                {!upiOff && !showCard && (
                  <button onClick={() => setShowCard(true)} className="mx-auto mt-3 block text-[12px] font-semibold text-muted-foreground underline">Pay by card or net banking instead</button>
                )}
                <DocuFastPay
                  open={dfpay}
                  onClose={() => setDfpay(false)}
                  amount={amount}
                  service={application.service_name}
                  reference={application.reference}
                  paid={payment?.status === "Paid"}
                  utr={payment?.upi_ref || payment?.utr}
                  post={dfpayPost}
                  refresh={dfpayRefresh}
                  onCard={() => { setDfpay(false); setShowCard(true); payOnline(); }}
                />
                {payError && <p className="mt-2 text-[11px] font-medium text-red-600">{payError}</p>}
                {payNote && <p className="mt-2 text-[11px] font-medium text-emerald-700">{payNote}</p>}
                {upiOff && (
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">
                    UPI, cards, net banking &amp; wallets · Secured by Razorpay
                  </p>
                )}
                <p className={`${upiOff ? "mt-1" : "mt-2"} text-center text-[11px] text-muted-foreground`}>
                  Your application is submitted to our team as soon as payment is confirmed.
                </p>
              </>
              )}
            </div>

            {!showManual && (
              <button
                onClick={() => setShowManual(true)}
                className="mx-auto mb-2 block text-[12px] font-semibold text-muted-foreground underline"
              >
                Having trouble? Pay manually with UPI QR
              </button>
            )}

            {showManual && (
            <>
            <p className="mb-2 px-1 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Pay manually with UPI
            </p>
            <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
              <div className="bg-navy px-4 py-3 text-center">
                <p className="text-sm font-semibold text-white">SCAN &amp; PAY WITH ANY UPI APP</p>
              </div>

              <div className="p-5">
                <div className="text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Amount to pay</p>
                  <p className="mt-1 font-heading text-3xl font-bold text-navy">
                    {application ? `₹${amount}` : "—"}
                  </p>
                  {application && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {application.service_name} · {application.reference}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex justify-center">
                  <div className="rounded-xl border border-border bg-white p-2">
                    <QRCodeSVG
                      value={upiLink}
                      size={256}
                      level="M"
                      marginSize={1}
                      role="img"
                      aria-label="DocuFast India UPI payment QR code"
                      className="h-64 w-64"
                    />
                  </div>
                </div>

                <p className="mt-3 text-center text-[11px] text-muted-foreground">
                  Scan the QR with any UPI app. The amount is filled in for you.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-border bg-white p-4 shadow-card">
              <p className="text-xs font-semibold text-muted-foreground">UPI ID</p>
              <button
                onClick={copyUpi}
                className="mt-1.5 flex w-full items-center justify-between rounded-xl border border-input bg-secondary/60 px-3 py-2.5 text-left"
              >
                <span className="font-mono text-sm font-semibold text-navy">{UPI_ID}</span>
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              {copied && (
                <p className="mt-1.5 text-[11px] font-medium text-emerald-600">UPI ID copied to clipboard.</p>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Or copy the UPI ID, open any UPI app (PhonePe, Google Pay, Paytm, BHIM), and pay the amount shown above.
              </p>
            </div>

            <div className="mt-4">
              <PaymentProofForm onSubmit={submitProof} submitting={submitting} />
            </div>
            </>
            )}

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-white p-4 shadow-card">
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Phone className="h-4 w-4 text-navy" /> <span className="font-semibold">8374968022</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Globe className="h-4 w-4 text-navy" /> www.docufast.india
              </div>
            </div>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}