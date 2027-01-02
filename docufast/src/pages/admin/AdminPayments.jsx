import React, { useState, useEffect } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Tabs, SearchBox, Toolbar, StatGrid, Stat as KStat } from "@/components/admin/ui";
import EmptyState from "@/components/EmptyState";
import { CreditCard, TrendingUp, ShieldCheck, X, Eye } from "lucide-react";
import { backend } from "@/api/backend";
import { Image } from "@/components/ui/image";
import { pushNotify } from "@/lib/push";
import { supabase } from "@/lib/supabase";

const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

export default function AdminPayments() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [proofUrls, setProofUrls] = useState({});
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    setLoading(true);
    backend.entities.Payment.list("-created_date", 200)
      .then(setPayments)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const reload = () => {
    backend.entities.Payment.list("-created_date", 200).then(setPayments).catch(() => {});
  };

  const filtered = payments.filter((p) => {
    const matchStatus = filter === "All" || p.status === filter;
    const q = query.toLowerCase();
    const matchQuery =
      !q ||
      (p.reference || "").toLowerCase().includes(q) ||
      (p.customer_name || "").toLowerCase().includes(q) ||
      (p.application_ref || "").toLowerCase().includes(q) ||
      (p.utr || "").toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const totalGovt = filtered.reduce((s, p) => s + (p.government_fee || 0), 0);
  const totalCharge = filtered.reduce((s, p) => s + (p.service_charge || 0), 0);
  const totalAll = filtered.reduce((s, p) => s + (p.total || 0), 0);

  const toggleProof = async (p) => {
    if (proofUrls[p.id]) {
      setProofUrls((m) => {
        const next = { ...m };
        delete next[p.id];
        return next;
      });
      return;
    }
    try {
      const res = await backend.integrations.Core.CreateFileSignedUrl({
        file_uri: p.payment_proof_uri,
      });
      if (res?.signed_url) {
        setProofUrls((m) => ({ ...m, [p.id]: res.signed_url }));
      }
    } catch {}
  };

  const setPaymentStatus = async (p, status, appStatus) => {
    setBusy(p.id);
    try {
      await backend.entities.Payment.update(p.id, { status });
      if (appStatus && p.application_id) {
        await backend.entities.Application
          .update(p.application_id, { status: appStatus })
          .then(() => pushNotify("status", p.application_id))
          .catch(() => {});
      }
      reload();
    } catch {
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminLayout title="Payments" subtitle="Money received from customers, UPI checks and refunds">
      <StatGrid className="md:grid-cols-3">
        <KStat label="Total collected" value={`₹${Number(totalAll || 0).toLocaleString("en-IN")}`} icon={CreditCard} tone="green" />
        <KStat label="Our service charges" value={`₹${Number(totalCharge || 0).toLocaleString("en-IN")}`} icon={CreditCard} tone="gold" />
        <KStat label="Official fees (info only)" value={`₹${Number(totalGovt || 0).toLocaleString("en-IN")}`} hint="Paid to departments, not to us" icon={CreditCard} tone="sky" />
      </StatGrid>
      <Toolbar className="mt-4">
        <Tabs value={filter} onChange={setFilter} items={["All", "Paid", "Pending", "Refunded", "Failed", "DocuFast Pay"].map((f) => [f, f])} />
        <SearchBox value={query} onChange={setQuery} placeholder="Payment ID, customer, application or UTR" />
      </Toolbar>
      {filter === "DocuFast Pay" ? <UpiCredits payments={payments} onMatched={reload} /> : (
      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-2xl border border-border bg-white p-4 shadow-card text-sm text-muted-foreground">
            Loading…
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={CreditCard} title="No payments found" description="Try a different search or filter." />
        ) : (
          filtered.map((p) => (
            <div key={p.id} className="rounded-2xl border border-border bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-navy">{p.reference}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    p.status === "Paid"
                      ? "bg-emerald-100 text-emerald-700"
                      : p.status === "Pending"
                        ? "bg-amber-100 text-amber-700"
                        : p.status === "Refunded"
                          ? "bg-secondary text-muted-foreground"
                          : "bg-red-100 text-red-700"
                  }`}
                >
                  {p.status}
                </span>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-foreground">{p.service_name}</h3>
              <p className="text-[11px] text-muted-foreground">
                {p.customer_name} · App {p.application_ref} · {fmtDate(p.created_date)}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Breakdown label="Official fee" value={p.government_fee || 0} tone="text-blue-700" />
                <Breakdown label="Service Charge" value={p.service_charge || 0} tone="text-gold" />
                <Breakdown label="Total" value={p.total || 0} tone="text-emerald-700" bold />
              </div>

              {p.utr && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  UTR: <span className="font-mono font-semibold text-foreground">{p.utr}</span>
                </p>
              )}

              {p.payment_proof_uri && (
                <div className="mt-2">
                  <button
                    onClick={() => toggleProof(p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-navy hover:bg-secondary/60"
                  >
                    <Eye className="h-3.5 w-3.5" /> {proofUrls[p.id] ? "Hide proof" : "View proof"}
                  </button>
                  {proofUrls[p.id] && (
                    <div className="mt-2 overflow-hidden rounded-xl border border-border">
                      <Image
                        src={proofUrls[p.id]}
                        alt="Payment proof"
                        fittingType="fit"
                        className="max-h-80 w-full"
                      />
                    </div>
                  )}
                </div>
              )}

              {p.status === "Pending" && p.payment_proof_uri && (
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => setPaymentStatus(p, "Paid", "Under Review")}
                    disabled={busy === p.id}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-60"
                  >
                    <ShieldCheck className="h-4 w-4" /> Verify
                  </button>
                  <button
                    onClick={() => setPaymentStatus(p, "Failed")}
                    disabled={busy === p.id}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-xs font-bold text-red-600 disabled:opacity-60"
                  >
                    <X className="h-4 w-4" /> Reject
                  </button>
                </div>
              )}
              {p.status === "Pending" && !p.payment_proof_uri && (
                <p className="mt-2 text-[11px] font-medium text-amber-600">
                  Awaiting payment proof from customer.
                </p>
              )}
            </div>
          ))
        )}
      </div>
      )}
    </AdminLayout>
  );
}

function Summary({ label, value, tone }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <div className={`mx-auto flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
        <TrendingUp className="h-4 w-4" />
      </div>
      <p className="mt-2 font-heading text-lg font-bold text-foreground">₹{value.toLocaleString()}</p>
      <p className="text-[10px] font-medium text-muted-foreground">{label}</p>
    </div>
  );
}

function Breakdown({ label, value, tone, bold }) {
  return (
    <div className="rounded-xl bg-secondary/60 py-2">
      <p className={`text-sm ${bold ? "font-bold" : "font-semibold"} ${tone}`}>₹{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}
// DocuFast Pay: every HDFC credit e-mail we received, and the ones waiting for the office to match.
const CLUE = { ref: "UPI ref from app", ref4: "last 4 digits", name: "name", phone: "phone", app: "UPI app", known: "saved payer", office: "office" };
function UpiCredits({ payments, onMatched }) {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const load = React.useCallback(() => {
    supabase.from("upi_credits").select("*").order("received_at", { ascending: false }).limit(100)
      .then(({ data, error }) => { if (error) setErr(error.message); setRows(data || []); });
  }, []);
  useEffect(() => { load(); }, [load]);
  const match = async (c, paymentId) => {
    setBusy(c.id); setErr("");
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/create-order", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ method: "upi-match", credit_id: c.id, payment_id: paymentId }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Could not match");
      load(); onMatched?.();
    } catch (e) { setErr(e.message); } finally { setBusy(""); }
  };
  if (!rows) return <div className="rounded-2xl border border-border bg-white p-4 text-sm text-muted-foreground shadow-card">Loading…</div>;
  const open = rows.filter((c) => c.status === "unmatched");
  return (
    <div className="space-y-2.5">
      {err && <p className="text-xs font-medium text-red-600">{err}</p>}
      <p className="text-[12px] text-muted-foreground">{open.length ? `${open.length} payment${open.length > 1 ? "s" : ""} to check.` : "Nothing to check."} Bank credit e-mails of the last days; "Ignored" ones matched no online order (counter payments).</p>
      {rows.length === 0 && <EmptyState icon={CreditCard} title="No UPI credits yet" description="They appear here when HDFC's credit e-mails arrive." />}
      {rows.map((c) => {
        const cands = (c.match_info?.candidates || []);
        const same = payments.filter((p) => p.status === "Pending" && Number(p.total) === Number(c.amount) && !cands.some((x) => x.payment_id === p.id));
        return (
          <div key={c.id} className="rounded-2xl border border-border bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <span className="font-heading text-base font-bold text-navy">₹{Number(c.amount).toFixed(2)}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.status === "matched" ? "bg-emerald-100 text-emerald-700" : c.status === "unmatched" ? "bg-amber-100 text-amber-700" : "bg-secondary text-muted-foreground"}`}>
                {c.status === "matched" ? "Matched" : c.status === "unmatched" ? "To check" : "Ignored"}
              </span>
            </div>
            <p className="mt-1 text-[12px] font-semibold text-foreground">{c.sender_name || "Unknown sender"} <span className="font-mono font-normal text-muted-foreground">{c.sender_vpa}</span></p>
            <p className="text-[11px] text-muted-foreground">UPI ref <span className="font-mono">{c.upi_ref}</span> · {new Date(c.received_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
            {c.status === "matched" && (
              <p className="mt-1 text-[11px] text-emerald-700">Order {payments.find((p) => p.id === c.payment_id)?.application_ref || c.payment_id}{c.match_info?.clues ? ` · by ${c.match_info.clues.map((k) => CLUE[k] || k).join(", ")}` : ""}</p>
            )}
            {c.note && c.status !== "matched" && <p className="mt-1 text-[11px] text-amber-700">{c.note}</p>}
            {c.status !== "matched" && (cands.length > 0 || same.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {[...cands.map((x) => ({ id: x.payment_id, label: x.ref, clues: x.clues })), ...same.map((p) => ({ id: p.id, label: p.application_ref, clues: [] }))]
                  .filter((x) => payments.some((p) => p.id === x.id && p.status !== "Paid"))
                  .map((x) => (
                    <button key={x.id} disabled={busy === c.id} onClick={() => match(c, x.id)}
                      className="rounded-lg border border-emerald-300 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
                      Match to {x.label || "order"} {payments.find((p) => p.id === x.id)?.customer_name ? `· ${payments.find((p) => p.id === x.id).customer_name}` : ""}{x.clues?.length ? ` (${x.clues.map((k) => CLUE[k] || k).join(", ")})` : ""}
                    </button>
                  ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
