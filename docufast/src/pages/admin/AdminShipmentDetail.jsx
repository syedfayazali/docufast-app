import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Phone, Scale, Send } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { ButtonLoader, InlineLoader, ErrorState } from "@/components/loaders";
import { backend } from "@/api/backend";
import { STATUS_STYLE, statusText, serviceLabel, ZONES, inr, kg, when, shipmentsApi } from "@/lib/delivery";

const STATUSES = ["Received", "Booked", "In transit", "Out for delivery", "Delivered", "Not delivered", "Returned", "Cancelled"];
const NEXT = { Paid: "Received", Received: "Booked", Booked: "In transit", "In transit": "Out for delivery", "Out for delivery": "Delivered" };
const field = "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-gold";

function Row({ k, v }) {
  return <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div>;
}

export default function AdminShipmentDetail() {
  const { id } = useParams();
  const [s, setS] = useState(null);
  const [events, setEvents] = useState([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [w, setW] = useState({ grams: "", zone: "" });
  const [u, setU] = useState({ status: "", tracking_number: "", postage_paid_inr: "", place: "", message: "", notify: true });

  const load = () =>
    Promise.all([backend.entities.Shipment.get(id), backend.entities.ShipmentEvent.filter({ shipment_id: id }, "-created_date", 100)])
      .then(([row, evs]) => {
        setS(row);
        setEvents(evs);
        setFailed(false);
        setU((x) => ({ ...x, status: x.status || NEXT[row.status] || "In transit", tracking_number: x.tracking_number || row.tracking_number || "" }));
      })
      .catch(() => setFailed(true));

  useEffect(() => { load(); }, [id]);

  const run = async (name, body) => {
    setBusy(name);
    setMsg(null);
    try {
      const r = await shipmentsApi({ ...body, shipment_id: id });
      const note = r.diff_inr > 0 ? `Customer asked to pay ₹${r.diff_inr} more.` : r.diff_inr < 0 ? `Refund ₹${-r.diff_inr} to the customer.` : "Saved.";
      setMsg({ ok: true, text: `${note}${r.notified === false ? " (Customer notification failed.)" : ""}` });
      setU((x) => ({ ...x, status: "", place: "", message: "" }));
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy("");
    }
  };

  if (failed) return <AdminLayout title="Shipment"><ErrorState title="Shipment not found" onRetry={load} /></AdminLayout>;
  if (!s) return <AdminLayout title="Shipment"><InlineLoader message="Loading shipment…" /></AdminLayout>;

  const paid = s.payment_status === "Paid";
  const canWeigh = paid && ["Paid", "Received", "Top-up due"].includes(s.status);

  return (
    <AdminLayout>
      <Link to="/admin-shipments" className="text-xs font-semibold text-gold">← All shipments</Link>
      <div className="mt-2 flex items-start justify-between gap-2">
        <div>
          <h1 className="font-heading text-lg font-bold text-navy">{s.reference}</h1>
          <p className="text-xs text-muted-foreground">{serviceLabel(s.service)} · {ZONES[s.zone]} · booked {when(s.created_date)}</p>
        </div>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[s.status] || ""}`}>{statusText(s.status)}</span>
      </div>

      {msg && <p className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}

      <section className="mt-3 grid gap-3 sm:grid-cols-2">
        {[["From", s.sender_name, s.sender_phone, s.sender_address, s.sender_pin], ["To", s.receiver_name, s.receiver_phone, s.receiver_address, s.receiver_pin]].map(([h, n, p, a, pin]) => (
          <div key={h} className="rounded-xl border border-border bg-white p-3 shadow-card">
            <p className="text-[11px] font-bold uppercase text-muted-foreground">{h}</p>
            <p className="mt-1 text-sm font-bold">{n}</p>
            <a href={`tel:${p}`} className="inline-flex items-center gap-1 text-xs font-semibold text-gold"><Phone className="h-3.5 w-3.5" />{p}</a>
            <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{a}, {pin}</p>
          </div>
        ))}
      </section>

      <section className="mt-3 rounded-xl border border-border bg-white p-3 shadow-card">
        <Row k="Contents" v={s.contents} />
        <Row k="Declared value" v={inr(s.declared_value_inr)} />
        <Row k="Weight" v={`${kg(s.declared_weight_g)} declared${s.real_weight_g ? ` · ${kg(s.real_weight_g)} weighed` : ""}`} />
        {s.size_note && <Row k="Size" v={s.size_note} />}
        <div className="my-2 border-t border-border" />
        <Row k="Postage charged" v={inr(s.postage_inr)} />
        <Row k="DocuFast fee" v={inr(s.fee_inr)} />
        <Row k="Customer paid" v={paid ? inr(Number(s.total_inr) + (s.topup_order_id && s.status !== "Top-up due" ? Number(s.topup_inr || 0) : 0)) : "Not paid"} />
        {s.postage_paid_inr != null && <Row k="Postage paid at counter" v={inr(s.postage_paid_inr)} />}
        {s.admin_note && <p className="mt-2 whitespace-pre-line rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{s.admin_note}</p>}
      </section>

      {canWeigh && (
        <section className="mt-3 rounded-xl border border-border bg-white p-3 shadow-card">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold"><Scale className="h-4 w-4" /> 1. Weigh at the counter</h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <input className={field} inputMode="numeric" placeholder="Weight in grams" value={w.grams} onChange={(e) => setW({ ...w, grams: e.target.value.replace(/\D/g, "") })} />
            <select className={field} value={w.zone} onChange={(e) => setW({ ...w, zone: e.target.value })}>
              <option value="">Zone: {ZONES[s.zone]}</option>
              {Object.entries(ZONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <button disabled={!w.grams || !!busy} onClick={() => run("weigh", { action: "weigh", real_weight_g: Number(w.grams), zone: w.zone || undefined })} className="mt-2 flex h-10 w-full items-center justify-center rounded-lg bg-navy text-sm font-semibold text-white disabled:opacity-50">
            {busy === "weigh" ? <ButtonLoader>Saving…</ButtonLoader> : "Save weight"}
          </button>
          <p className="mt-1.5 text-[11px] text-muted-foreground">If it lands in a higher slab, the customer is asked to pay the difference. A lower slab is noted for refund.</p>
        </section>
      )}

      {paid && s.status !== "Top-up due" && (
        <section className="mt-3 rounded-xl border border-border bg-white p-3 shadow-card">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold"><Send className="h-4 w-4" /> {canWeigh ? "2. " : ""}Update status</h2>
          <div className="mt-2 space-y-2">
            <select className={field} value={u.status} onChange={(e) => setU({ ...u, status: e.target.value })}>
              {STATUSES.map((x) => <option key={x}>{x}</option>)}
            </select>
            {(u.status === "Booked" || s.tracking_number) && (
              <div className="grid grid-cols-2 gap-2">
                <input className={field} placeholder="India Post article no." value={u.tracking_number} onChange={(e) => setU({ ...u, tracking_number: e.target.value.toUpperCase() })} />
                <input className={field} inputMode="decimal" placeholder="Postage paid ₹" value={u.postage_paid_inr} onChange={(e) => setU({ ...u, postage_paid_inr: e.target.value })} />
              </div>
            )}
            <input className={field} placeholder="Place (optional), e.g. Hyderabad NSH" value={u.place} onChange={(e) => setU({ ...u, place: e.target.value })} />
            <input className={field} placeholder="Message to customer (optional)" value={u.message} onChange={(e) => setU({ ...u, message: e.target.value })} />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={u.notify} onChange={(e) => setU({ ...u, notify: e.target.checked })} /> Notify the customer (push and email)</label>
            <button disabled={!!busy} onClick={() => run("update", { action: "update", ...u })} className="flex h-10 w-full items-center justify-center rounded-lg bg-gold text-sm font-bold text-navy disabled:opacity-50">
              {busy === "update" ? <ButtonLoader>Saving…</ButtonLoader> : `Mark as ${u.status || "…"}`}
            </button>
          </div>
        </section>
      )}

      <section className="mt-3 rounded-xl border border-border bg-white p-3 shadow-card">
        <h2 className="mb-2 font-heading text-sm font-bold">History</h2>
        {events.length === 0 ? <p className="text-xs text-muted-foreground">No updates yet.</p> : (
          <ol className="space-y-2">
            {events.map((e) => (
              <li key={e.id} className="border-l-2 border-gold pl-3">
                <p className="text-sm font-semibold">{statusText(e.status)} <span className="text-[11px] font-normal text-muted-foreground">· {when(e.created_date)}{e.notified_at ? " · notified" : ""}</span></p>
                {(e.place || e.message) && <p className="text-xs text-muted-foreground">{[e.place, e.message].filter(Boolean).join(" · ")}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </AdminLayout>
  );
}
