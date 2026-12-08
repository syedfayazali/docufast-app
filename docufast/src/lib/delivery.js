// DocuFast Delivery (parcels sent via India Post): shared browser helpers.
import { supabase } from "@/lib/supabase";
import { playTone } from "@/lib/sounds";
import { closePayWindow } from "@/lib/native";

export const DELIVERY_FEE = 20;
export const OFFICE = "DocuFast office, B.K. Reddy Colony, Mahabubnagar 509001";
export const INDIA_POST_SITE = "https://www.indiapost.gov.in";

export const SERVICES = {
  speed_post_parcel: { label: "DocuFast Express", carrier: "via India Post Speed Post", tag: "Faster · tracked" },
  india_post_parcel: { label: "DocuFast Economy", carrier: "via India Post Parcel", tag: "Cheaper · tracked" },
};
export const serviceLabel = (s) => SERVICES[s]?.label || "DocuFast Delivery";

export const ZONES = { local: "local", state: "within Telangana", metro: "metro city", other: "other state" };

// Customer-facing order of the main statuses (exceptions are shown as they happen).
export const FLOW = ["Paid", "Received", "Booked", "In transit", "Out for delivery", "Delivered"];

export const STATUS_STYLE = {
  "Pending payment": "bg-secondary text-muted-foreground",
  Paid: "bg-amber-50 text-amber-800",
  Received: "bg-amber-50 text-amber-800",
  "Top-up due": "bg-red-50 text-red-700",
  Booked: "bg-blue-50 text-blue-700",
  "In transit": "bg-blue-50 text-blue-700",
  "Out for delivery": "bg-indigo-50 text-indigo-700",
  Delivered: "bg-emerald-50 text-emerald-700",
  "Not delivered": "bg-red-50 text-red-700",
  Returned: "bg-red-50 text-red-700",
  Cancelled: "bg-secondary text-muted-foreground",
};

/** What the customer should read for each status. */
export const statusText = (s) =>
  ({
    "Pending payment": "Not paid yet",
    Paid: "Waiting for drop-off",
    Received: "Received at DocuFast",
  }[s] || s);

/** Rough progress for the bar on lists (0–100). */
export const progress = (s) => {
  const i = FLOW.indexOf(s === "Top-up due" ? "Received" : s);
  if (s === "Delivered") return 100;
  if (i < 0) return 8;
  return Math.round(((i + 1) / FLOW.length) * 100);
};

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const kg = (g) => `${(Number(g || 0) / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} kg`;
export const when = (d) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

export async function shipmentsApi(body) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/shipments", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Something went wrong. Please try again.");
  return json;
}

function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window. Check your internet connection."));
    document.body.appendChild(s);
  });
}

/**
 * Open Razorpay for a checkout returned by the server, then ask the server to confirm.
 * onConfirming(true) is called while the server checks the payment.
 * Returns true when paid, false when the window was closed without paying.
 */
export async function payAndVerify(checkout, { description, onConfirming } = {}) {
  await loadRazorpay();
  const outcome = await new Promise((resolve) => {
    const rzp = new window.Razorpay({
      key: checkout.key_id,
      order_id: checkout.order_id,
      webview_intent: true,   // show UPI apps (GPay, PhonePe…) inside the DocuFast app
      amount: checkout.amount,
      currency: checkout.currency,
      name: "DocuFast India",
      description: description || "DocuFast Delivery",
      prefill: checkout.prefill,
      theme: { color: "#0B1F4B" },
      handler: (resp) => { closePayWindow(); resolve({ ok: true, resp }); },
      modal: { ondismiss: () => resolve({ ok: false }) },
    });
    rzp.open();
  });
  onConfirming?.(true);
  try {
    const body = { action: "verify", order_id: checkout.order_id };
    if (outcome.ok) {
      body.payment_id = outcome.resp.razorpay_payment_id;
      body.signature = outcome.resp.razorpay_signature;
    }
    for (let i = 0; i < 4; i += 1) {
      try {
        const r = await shipmentsApi(body);
        const paid = r.payment_status === "Paid" || r.status !== "Pending payment";
        if (paid) playTone("payment-done");
        return paid;
      } catch (e) {
        if (!outcome.ok) return false; // closed without paying: "not paid" is the expected answer
        if (i === 3) throw new Error("If money was deducted, we'll confirm it automatically within a few minutes.");
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    return false;
  } finally {
    onConfirming?.(false);
  }
}
