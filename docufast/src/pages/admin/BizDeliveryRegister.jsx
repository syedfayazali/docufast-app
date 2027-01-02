import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Tabs, Empty } from "@/components/admin/ui";
import { Truck, Printer, ArrowLeft, UserPlus, Check, RotateCcw, ClipboardList, Pencil, Bike } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { rupee, rupee2, fmtDate, todayISO, phone10, getBusiness } from "@/lib/biz";
import { dfRiders, linkRider, riderJobPay, sendRegisterToRider, cancelRiderJob } from "@/lib/dfRider";
import { EVENT_LABEL } from "@/lib/tracking";

/**
 * Delivery register. Every bill marked "Doorstep delivery" waits here. Tick the ones going out, pick a
 * rider, and "Make register" gives each a docket number and the sheet a register number. Print it (A4
 * landscape, same layout as the paper register) and hand it to the rider; mark each one delivered or
 * returned when the rider is back. Returned bills wait again for the next register.
 */
const BILL_COLS = "id,invoice_number,date,customer_name,customer_company,customer_phone,customer_address,items,total_amount,advance_payment,status,delivery_status,docket_no,delivery_register_id";
const due = (b) => (b.status === "paid" ? 0 : Math.max(0, Number(b.total_amount) - Number(b.advance_payment || 0)));
const itemText = (b) => {
  const names = [...new Set((b.items || []).map((it) => it.product_name).filter(Boolean))];
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} + ${names.length - 3} more` : names.join(", ");
};
const inp = "h-11 rounded-xl border border-border bg-white px-3 text-base font-medium";

export default function BizDeliveryRegister() {
  const navigate = useNavigate();
  const { can } = useStaffAccess();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "todo";
  const setTab = (t) => setParams(t === "todo" ? {} : { tab: t }, { replace: true });
  const [bills, setBills] = useState(null);
  const [regs, setRegs] = useState(null);
  const [riders, setRiders] = useState([]);
  const [sel, setSel] = useState([]);
  const [rider, setRider] = useState("");
  const [date, setDate] = useState(todayISO());
  const [adding, setAdding] = useState(false);
  const [nr, setNr] = useState({ name: "", phone: "", vehicle_no: "" });
  const [busy, setBusy] = useState(false);

  const load = () => {
    supabase.from("biz_invoices").select(BILL_COLS).in("delivery_status", ["pending", "returned"]).neq("status", "cancelled").order("date").order("invoice_number").then(({ data }) => setBills(data || []));
    supabase.from("biz_delivery_registers").select("*").order("date", { ascending: false }).order("register_no", { ascending: false }).limit(200).then(({ data }) => setRegs(data || []));
    supabase.from("biz_riders").select("*").order("name").then(({ data }) => setRiders(data || []));
  };
  useEffect(load, []);

  const addRider = async () => {
    if (!nr.name.trim()) return dfAlert("Enter the rider's name.");
    const { data, error } = await supabase.from("biz_riders").insert({ name: nr.name.trim(), phone: phone10(nr.phone) || null, vehicle_no: nr.vehicle_no.trim().toUpperCase() || null }).select().single();
    if (error) return dfAlert(error.message);
    setRiders((xs) => [...xs, data].sort((a, b) => a.name.localeCompare(b.name)));
    setRider(data.id); setAdding(false); setNr({ name: "", phone: "", vehicle_no: "" });
  };
  const make = async () => {
    if (!sel.length) return dfAlert("Tick the bills going out with the rider.");
    if (!rider) return dfAlert("Pick the delivery rider.");
    setBusy(true);
    const { data, error } = await supabase.rpc("create_delivery_register", { p_bill_ids: sel, p_rider_id: rider, p_date: date || todayISO() });
    setBusy(false);
    if (error) return dfAlert(error.message);
    navigate(`/admin-deliveries/${data}?send=1`);
  };
  const all = bills && bills.length > 0 && sel.length === bills.length;
  const selTotal = (bills || []).filter((b) => sel.includes(b.id)).reduce((s, b) => s + due(b), 0);

  return (
    <AdminLayout title="Delivery register" subtitle="Doorstep-delivery bills wait here. Tick the ones going out, pick a rider, print the register and hand it over." wide>
      <Tabs value={tab} onChange={setTab} className="mb-3" items={[["todo", "To deliver", bills?.length], ["out", "Out with riders", regs?.filter((r) => r.status === "out").length], ["all", "All registers", regs?.length], ["riders", "Delivery riders", riders.filter((r) => r.active).length]]} />
      {tab === "riders" && <RidersPanel riders={riders} setRiders={setRiders} canEdit={can("crm", "act")} />}
      {tab === "todo" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
          <Card flush>
            {bills === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : bills.length === 0 ? (
              <Empty icon={Truck} title="Nothing waiting for delivery" text="Bills saved with “Doorstep delivery” show up here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2"><input type="checkbox" aria-label="Tick all" checked={all} onChange={() => setSel(all ? [] : bills.map((b) => b.id))} className="h-4 w-4" /></th>
                    <th className="px-2 py-2">Bill</th><th className="px-2 py-2">Customer</th><th className="px-2 py-2">Address</th><th className="px-2 py-2">Items</th><th className="px-2 py-2 text-right">To collect</th>
                  </tr></thead>
                  <tbody>
                    {bills.map((b) => (
                      <tr key={b.id} onClick={() => setSel((xs) => (xs.includes(b.id) ? xs.filter((x) => x !== b.id) : [...xs, b.id]))} className={`cursor-pointer border-t border-border align-top ${sel.includes(b.id) ? "bg-[#FFF6DE]" : "hover:bg-secondary/50"}`}>
                        <td className="px-3 py-2.5"><input type="checkbox" aria-label={`Tick ${b.invoice_number}`} checked={sel.includes(b.id)} readOnly className="h-4 w-4" /></td>
                        <td className="px-2 py-2.5 whitespace-nowrap"><Link to={`/admin-bills/${b.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-blue-700 hover:underline">{b.invoice_number}</Link><span className="block text-xs text-muted-foreground">{fmtDate(b.date)}</span>{b.delivery_status === "returned" && <Badge tone="red">Returned · send again</Badge>}</td>
                        <td className="px-2 py-2.5"><span className="font-semibold text-navy">{b.customer_company || b.customer_name}</span>{b.customer_phone && <span className="block text-xs text-muted-foreground">{b.customer_phone}</span>}</td>
                        <td className="max-w-[260px] px-2 py-2.5 text-xs text-muted-foreground">{b.customer_address || <span className="font-bold text-red-700">No address on the bill</span>}</td>
                        <td className="max-w-[220px] px-2 py-2.5 text-xs">{itemText(b)}</td>
                        <td className="px-2 py-2.5 text-right font-bold tabular-nums">{due(b) > 0 ? rupee(due(b)) : <span className="text-emerald-700">Paid</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
            <Card title="Hand over to a rider">
              <p className="mb-3 text-sm font-semibold text-navy">{sel.length} bill{sel.length === 1 ? "" : "s"} ticked{selTotal > 0 ? ` · collect ${rupee(selTotal)}` : ""}</p>
              <label className="flex flex-col gap-1 text-xs font-bold text-navy">Delivery rider
                <select className={inp} value={rider} onChange={(e) => setRider(e.target.value)}>
                  <option value="">Pick a rider…</option>
                  {riders.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name}{r.vehicle_no ? ` · ${r.vehicle_no}` : ""}</option>)}
                </select>
              </label>
              {(() => { const r = riders.find((x) => x.id === rider); return r && (
                <div className="mt-2 rounded-lg bg-secondary/50 px-3 py-2 text-xs text-navy"><b>{r.name}</b> · {r.phone || "no phone"} · {r.vehicle_no || "no vehicle no."}<span className="block text-muted-foreground">Printed on the register like this.</span></div>
              ); })()}
              {can("crm", "act") && !adding && <button type="button" onClick={() => setAdding(true)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-blue-700"><UserPlus className="h-3.5 w-3.5" /> Add a new rider</button>}
              {adding && (
                <div className="mt-2 space-y-2 rounded-xl bg-secondary/50 p-3">
                  <input className={inp + " w-full"} placeholder="Rider name" value={nr.name} onChange={(e) => setNr({ ...nr, name: e.target.value })} />
                  <input className={inp + " w-full"} placeholder="Mobile number" inputMode="numeric" value={nr.phone} onChange={(e) => setNr({ ...nr, phone: e.target.value })} />
                  <input className={inp + " w-full"} placeholder="Vehicle no. (optional)" value={nr.vehicle_no} onChange={(e) => setNr({ ...nr, vehicle_no: e.target.value })} />
                  <div className="flex gap-2"><button type="button" onClick={addRider} className="h-10 flex-1 rounded-lg bg-navy text-sm font-bold text-white">Save rider</button><button type="button" onClick={() => setAdding(false)} className="h-10 rounded-lg border border-border px-3 text-sm font-bold text-navy">Cancel</button></div>
                </div>
              )}
              <label className="mt-3 flex flex-col gap-1 text-xs font-bold text-navy">Delivery date<input type="date" className={inp} value={date} onChange={(e) => setDate(e.target.value)} /></label>
              {can("crm", "act") && <button type="button" disabled={busy} onClick={make} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy text-base font-bold text-white disabled:opacity-60"><ClipboardList className="h-5 w-5" /> {busy ? "Making…" : `Make register${sel.length ? ` (${sel.length})` : ""}`}</button>}
              <p className="mt-2 text-center text-xs text-muted-foreground">Gives each bill a docket number (DFI/DEL/…) and opens the register ready to print.</p>
            </Card>
          </div>
        </div>
      )}
      {(tab === "out" || tab === "all") && (
        <Card flush>
          {regs === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : (() => {
            const list = regs.filter((r) => tab === "all" || r.status === "out");
            if (!list.length) return <Empty icon={ClipboardList} title="No registers here" text="Make one from “To deliver”." />;
            return (
              <ul className="divide-y divide-border">
                {list.map((r) => (
                  <li key={r.id}><Link to={`/admin-deliveries/${r.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-secondary/50">
                    <span className="font-bold text-blue-700">{r.register_no}</span>
                    <span className="text-muted-foreground">{fmtDate(r.date)}</span>
                    <span className="font-semibold text-navy">{r.rider_name}</span>
                    <span className="text-muted-foreground">{r.bill_ids.length} deliver{r.bill_ids.length === 1 ? "y" : "ies"}</span>
                    <Badge tone={r.status === "out" ? "sky" : "green"} className="ml-auto">{r.status === "out" ? "Out with rider" : "Closed"}</Badge>
                  </Link></li>
                ))}
              </ul>
            );
          })()}
        </Card>
      )}
    </AdminLayout>
  );
}

/* ------------------------- delivery riders: add, edit, stop using ------------------------- */
const EMPTY_RIDER = { name: "", phone: "", vehicle_no: "", email: "" };
const GMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function RidersPanel({ riders, setRiders, canEdit }) {
  const [edit, setEdit] = useState(null); // null, or a rider being added/edited
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { riderJobPay().then((v) => setPay(String(v))); }, []);
  const savePay = async () => {
    const v = Number(pay);
    if (!Number.isFinite(v) || v < 0 || v > 1000) return dfAlert("Enter the pay in rupees, 0 to 1000.");
    const { error } = await supabase.from("biz_settings").upsert({ key: "rider_jobs", value: { pay: v } });
    if (error) return dfAlert(error.message.includes("security") ? "Only the owner can change the pay." : error.message);
    setNote(`Pay per office job saved: ₹${v}.`);
  };
  // Existing DF Rider riders (signed in with Gmail) come into this list, matched by Gmail or mobile.
  const importRiders = async () => {
    setBusy(true); setNote("");
    try {
      const list = await dfRiders();
      let added = 0, linked = 0;
      for (const e of list.filter((x) => x.active)) {
        const mine = riders.find((r) => r.dfr_id === e.id || (e.google_email && String(r.email || "").toLowerCase() === e.google_email.toLowerCase()) || (r.phone && phone10(r.phone) === phone10(e.phone)));
        const row = { name: e.name, phone: phone10(e.phone) || null, email: e.google_email || null, dfr_id: e.id, vehicle_no: mine?.vehicle_no || e.card?.vehicle?.rc || null, active: true };
        if (mine) { await supabase.from("biz_riders").update({ dfr_id: e.id, email: row.email || mine.email }).eq("id", mine.id); linked++; }
        else { await supabase.from("biz_riders").insert(row); added++; }
      }
      const { data } = await supabase.from("biz_riders").select("*").order("name");
      setRiders(data || []);
      setNote(`DF Rider: ${list.length} rider${list.length === 1 ? "" : "s"} found · ${added} added here · ${linked} linked.`);
    } catch (e) { dfAlert(e.message); } finally { setBusy(false); }
  };
  const save = async () => {
    const row = { name: String(edit.name || "").trim(), phone: phone10(edit.phone) || null, vehicle_no: String(edit.vehicle_no || "").trim().toUpperCase() || null, email: String(edit.email || "").trim().toLowerCase() || null };
    if (!row.name) return dfAlert("Enter the rider's name.");
    if (edit.phone && !row.phone) return dfAlert("Enter a 10-digit mobile number.");
    if (row.email && !GMAIL.test(row.email)) return dfAlert("Enter the Gmail address they sign in to DF Rider with.");
    if (row.email && !row.phone) return dfAlert("DF Rider needs the rider's mobile number too.");
    setBusy(true);
    const q = edit.id ? supabase.from("biz_riders").update(row).eq("id", edit.id) : supabase.from("biz_riders").insert(row);
    const { data, error } = await q.select().single();
    if (!error && edit.id) {
      // Registers still out with this rider show the new details too.
      await supabase.from("biz_delivery_registers").update({ rider_name: row.name, rider_phone: row.phone, vehicle_no: row.vehicle_no }).eq("rider_id", edit.id).eq("status", "out");
    }
    if (error) { setBusy(false); return dfAlert(error.message.includes("biz_riders_email") ? "Another rider already has that Gmail." : error.message); }
    let saved = data, msg = "";
    // With a Gmail: the same rider in DF Rider (made or updated there), so office jobs reach their app.
    if (row.email && (row.email !== (edit.id ? riders.find((r) => r.id === edit.id)?.email : null) || !data.dfr_id)) {
      try { saved = { ...data, dfr_id: await linkRider(data) }; msg = `${row.name} is linked to DF Rider. They sign in there with ${row.email}.`; }
      catch (e) { msg = `Saved here, but not in DF Rider yet: ${e.message}`; }
    }
    setBusy(false);
    setRiders((xs) => [...xs.filter((x) => x.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
    setEdit(null); setNote(msg);
  };
  const toggle = async (r) => {
    if (r.active && !(await dfConfirm(`Stop using ${r.name}? They won't be offered for new registers. Old registers keep their name.`))) return;
    const { data, error } = await supabase.from("biz_riders").update({ active: !r.active }).eq("id", r.id).select().single();
    if (error) return dfAlert(error.message);
    setRiders((xs) => xs.map((x) => (x.id === r.id ? data : x)));
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card flush title="Delivery riders" subtitle="Picked on the register: the name, mobile and vehicle number print on the sheet. With their Gmail, office jobs also reach their DF Rider app."
        action={canEdit && <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={importRiders} className="h-10 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy disabled:opacity-60">Import from DF Rider</button><button type="button" onClick={() => setEdit({ ...EMPTY_RIDER })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-3 text-sm font-bold text-white"><UserPlus className="h-4 w-4" /> Add rider</button></div>}>
        {note && <p className="mx-4 mt-3 rounded-lg bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800">{note}</p>}
        {riders.length === 0 ? <Empty icon={Bike} title="No riders yet" text="Add your delivery riders with their mobile and vehicle number." /> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="px-4 py-2">Name</th><th className="px-2 py-2">Mobile</th><th className="px-2 py-2">Vehicle no.</th><th className="px-2 py-2">DF Rider</th><th className="px-2 py-2">Status</th><th /></tr></thead>
            <tbody>
              {riders.map((r) => (
                <tr key={r.id} className={`border-t border-border ${r.active ? "" : "opacity-60"}`}>
                  <td className="px-4 py-2.5 font-semibold text-navy">{r.name}</td>
                  <td className="px-2 py-2.5">{r.phone ? <a href={`tel:${r.phone}`} className="text-blue-700">{r.phone}</a> : "—"}</td>
                  <td className="px-2 py-2.5 font-mono">{r.vehicle_no || "—"}</td>
                  <td className="px-2 py-2.5 text-xs">{r.dfr_id ? <span className="font-bold text-emerald-700">✓ Linked<span className="block font-normal text-muted-foreground">{r.email}</span></span> : r.email ? <span className="font-bold text-amber-700">Not linked yet<span className="block font-normal text-muted-foreground">{r.email}</span></span> : <span className="text-muted-foreground">No Gmail</span>}</td>
                  <td className="px-2 py-2.5"><Badge tone={r.active ? "green" : "slate"}>{r.active ? "Active" : "Not in use"}</Badge></td>
                  <td className="px-2 py-2.5 text-right whitespace-nowrap">{canEdit && <>
                    <button type="button" onClick={() => setEdit({ ...r, phone: r.phone || "", vehicle_no: r.vehicle_no || "" })} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-bold text-navy"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                    <button type="button" onClick={() => toggle(r)} className="ml-1.5 h-8 rounded-lg border border-border px-2.5 text-xs font-bold text-muted-foreground">{r.active ? "Stop using" : "Use again"}</button>
                  </>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {edit && (
        <Card title={edit.id ? `Edit ${edit.name || "rider"}` : "Add a delivery rider"}>
          <div className="space-y-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Name<input className={inp} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Rider's full name" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Mobile number<input className={inp} inputMode="numeric" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="10-digit mobile" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Vehicle number<input className={inp} value={edit.vehicle_no} onChange={(e) => setEdit({ ...edit, vehicle_no: e.target.value.toUpperCase() })} placeholder="TS06AB1234" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Gmail for DF Rider<input className={inp} type="email" value={edit.email || ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} placeholder="rider.name@gmail.com" /><span className="font-normal text-muted-foreground">They sign in to the DF Rider app with this Google account. Office jobs you give them appear there.</span></label>
            {edit.id && <p className="text-xs text-muted-foreground">Registers still out with this rider get the new details too.</p>}
            <div className="flex gap-2"><button type="button" disabled={busy} onClick={save} className="h-11 flex-1 rounded-xl bg-navy text-sm font-bold text-white disabled:opacity-60">{busy ? "Saving…" : edit.id ? "Save changes" : "Add rider"}</button><button type="button" onClick={() => setEdit(null)} className="h-11 rounded-xl border border-border px-4 text-sm font-bold text-navy">Cancel</button></div>
          </div>
        </Card>
      )}
      {!edit && canEdit && (
        <Card title="Pay for office jobs" subtitle="What a rider earns in DF Rider for each bill or application job you give them (print deliveries keep their usual share).">
          <div className="flex gap-2"><span className="flex h-10 items-center text-sm font-bold text-navy">₹</span><input className={inp + " w-28"} inputMode="numeric" value={pay} onChange={(e) => setPay(e.target.value.replace(/[^\d.]/g, ""))} /><button type="button" onClick={savePay} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white">Save</button></div>
        </Card>
      )}
    </div>
  );
}

/* ------------------------- one register: view, mark, print ------------------------- */
export function BizDeliveryRegisterView() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [dfr, setDfr] = useState(null);   // { sent, skipped, error } after sending to DF Rider
  const [events, setEvents] = useState({});   // bill id -> its latest scan
  const { can } = useStaffAccess();
  const [reg, setReg] = useState(null);
  const [bills, setBills] = useState([]);
  const [biz, setBiz] = useState(null);
  const [riders, setRiders] = useState([]);
  useEffect(() => { supabase.from("biz_riders").select("*").eq("active", true).order("name").then(({ data }) => setRiders(data || [])); }, []);
  const changeRider = async (rid) => {
    const r = riders.find((x) => x.id === rid);
    if (!r) return;
    const { data, error } = await supabase.from("biz_delivery_registers").update({ rider_id: r.id, rider_name: r.name, rider_phone: r.phone, vehicle_no: r.vehicle_no }).eq("id", id).select().single();
    if (error) return dfAlert(error.message);
    setReg(data);
    setDfr({ sending: true }); setDfr(await sendRegisterToRider(id));   // the new rider gets the jobs (the old one's are taken off)
  };
  const load = async () => {
    const { data: r } = await supabase.from("biz_delivery_registers").select("*").eq("id", id).maybeSingle();
    setReg(r || false);
    if (r?.bill_ids?.length) {
      const { data } = await supabase.from("biz_invoices").select(BILL_COLS + ",rider_sent_at").in("id", r.bill_ids);
      setBills((data || []).sort((a, b) => String(a.docket_no).localeCompare(String(b.docket_no))));
      const { data: ev } = await supabase.from("biz_delivery_events").select("bill_id,event,at,rider_name,note").in("bill_id", r.bill_ids).order("at");
      const last = {}; for (const e of ev || []) last[e.bill_id] = e;
      setEvents(last);
    }
  };
  useEffect(() => { load(); getBusiness().then(setBiz); }, [id]);
  // Just made: send the bills to the rider's DF Rider app.
  useEffect(() => {
    if (params.get("send") !== "1") return;
    setParams({}, { replace: true });
    setDfr({ sending: true });
    sendRegisterToRider(id).then((r) => { setDfr(r); load(); });
  }, [id]);
  // The rider's scans arrive in the background: refresh every 30 s while the register is out.
  useEffect(() => { if (reg?.status !== "out") return; const t = setInterval(load, 30000); return () => clearInterval(t); }, [reg?.status, id]);
  const counts = useMemo(() => ({ delivered: bills.filter((b) => b.delivery_status === "delivered" && b.delivery_register_id === id).length, back: bills.filter((b) => b.delivery_status === "returned" || b.delivery_register_id !== id).length }), [bills, id]);

  const mark = async (b, status) => {
    const { error } = await supabase.rpc("record_delivery_scan", { p_code: b.docket_no || b.invoice_number, p_event: status });
    if (error) return dfAlert(error.message);
    setBills((xs) => xs.map((x) => (x.id === b.id ? { ...x, delivery_status: status } : x)));
    if (b.rider_sent_at) cancelRiderJob(b.invoice_number);   // marked by the office: off the rider's app
  };
  const close = async () => {
    const open = bills.filter((b) => b.delivery_status === "out" && b.delivery_register_id === id).length;
    if (open && !(await dfConfirm(`${open} deliver${open === 1 ? "y is" : "ies are"} not marked yet. They will go back to “To deliver”. Close the register?`))) return;
    for (const b of bills.filter((x) => x.delivery_status === "out" && x.delivery_register_id === id)) {
      await supabase.rpc("record_delivery_scan", { p_code: b.docket_no || b.invoice_number, p_event: "returned", p_note: "Register closed" });
      if (b.rider_sent_at) await cancelRiderJob(b.invoice_number);
    }
    const { error } = await supabase.from("biz_delivery_registers").update({ status: "closed" }).eq("id", id);
    if (error) return dfAlert(error.message);
    load();
  };

  if (reg === false) return <AdminLayout title="Register not found"><Card><Empty icon={ClipboardList} title="This register doesn't exist" /></Card></AdminLayout>;
  if (!reg || !biz) return <AdminLayout title="Loading…"><Card><p className="text-sm text-muted-foreground">Loading…</p></Card></AdminLayout>;
  const collect = bills.reduce((s, b) => s + due(b), 0);

  return (
    <AdminLayout title={`Delivery register ${reg.register_no}`} subtitle={`${fmtDate(reg.date)} · ${reg.rider_name}${reg.vehicle_no ? ` · ${reg.vehicle_no}` : ""} · ${bills.length} deliveries${collect > 0 ? ` · collect ${rupee(collect)}` : ""}`} wide
      action={<Link to="/admin-deliveries" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-white px-3 text-sm font-bold text-navy"><ArrowLeft className="h-4 w-4" /> Delivery register</Link>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Printer className="h-4 w-4" /> Print register</button>
        <Link to={`/admin-print-templates?tab=labels&register=${reg.id}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy">Print delivery labels</Link>
        {can("crm", "act") && reg.status === "out" && <button type="button" disabled={dfr?.sending} onClick={async () => { setDfr({ sending: true }); setDfr(await sendRegisterToRider(id)); load(); }} className="h-11 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy disabled:opacity-60">{dfr?.sending ? "Sending…" : "Send to DF Rider"}</button>}
        {reg.rider_phone && <a href={`https://wa.me/91${phone10(reg.rider_phone)}?text=${encodeURIComponent(`Delivery register ${reg.register_no} · ${fmtDate(reg.date)}\n` + bills.map((b, i) => `${i + 1}. ${b.customer_company || b.customer_name}${b.customer_phone ? ` (${b.customer_phone})` : ""}\n   ${b.customer_address || ""}${due(b) > 0 ? `\n   Collect ${rupee2(due(b))}` : ""}`).join("\n"))}`} target="_blank" rel="noopener" className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white">Send list to rider on WhatsApp</a>}
        {can("crm", "act") && reg.status === "out" && (
          <select aria-label="Change rider" value={reg.rider_id || ""} onChange={(e) => changeRider(e.target.value)} className="h-11 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-navy">
            {!riders.some((r) => r.id === reg.rider_id) && <option value={reg.rider_id || ""}>{reg.rider_name}</option>}
            {riders.map((r) => <option key={r.id} value={r.id}>Rider: {r.name}{r.vehicle_no ? ` · ${r.vehicle_no}` : ""}</option>)}
          </select>
        )}
        {can("crm", "act") && reg.status === "out" && <button type="button" onClick={close} className="h-11 rounded-xl border border-border bg-white px-4 text-sm font-bold text-navy">Close register</button>}
        <Badge tone={reg.status === "out" ? "sky" : "green"} className="ml-auto">{reg.status === "out" ? "Out with rider" : "Closed"} · {counts.delivered} delivered{counts.back ? ` · ${counts.back} returned` : ""}</Badge>
      </div>
      {dfr && !dfr.sending && (
        <p className={`mb-3 rounded-xl px-3 py-2 text-sm font-bold ${dfr.error ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
          {dfr.sent ? `Sent to ${reg.rider_name}'s DF Rider app: ${dfr.sent} deliver${dfr.sent === 1 ? "y" : "ies"}. They scan each label at pick-up and at hand-over; this list updates by itself.` : "Nothing sent to DF Rider."}{dfr.error ? ` ${dfr.error}` : ""}
        </p>
      )}
      <Card flush>
        <ul className="divide-y divide-border">
          {bills.map((b, i) => {
            const here = b.delivery_register_id === id;
            const st = here ? b.delivery_status : "returned";
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="w-6 text-muted-foreground">{i + 1}</span>
                <span className="w-36"><span className="block font-bold text-navy">{b.docket_no}</span><Link to={`/admin-bills/${b.id}`} className="text-xs font-bold text-blue-700 hover:underline">{b.invoice_number}</Link></span>
                <span className="min-w-[180px] flex-1"><span className="block font-semibold text-navy">{b.customer_company || b.customer_name}</span><span className="text-xs text-muted-foreground">{b.customer_address}</span>
                  {(events[b.id] || b.rider_sent_at) && <span className="mt-0.5 block text-xs font-semibold text-sky-800">{events[b.id] ? `${EVENT_LABEL[events[b.id].event]} · ${new Date(events[b.id].at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}${events[b.id].note === "Scanned in DF Rider" ? " · scanned in DF Rider" : ""}` : "In the rider's DF Rider app"}</span>}</span>
                <span className="w-24 text-right font-bold tabular-nums">{due(b) > 0 ? rupee(due(b)) : <span className="text-emerald-700">Paid</span>}</span>
                {st === "delivered" ? <Badge tone="green">Delivered</Badge> : st === "returned" ? <Badge tone="red">Returned</Badge> : can("crm", "act") && (
                  <span className="flex gap-2">
                    <button type="button" onClick={() => mark(b, "delivered")} className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white"><Check className="h-3.5 w-3.5" /> Delivered</button>
                    <button type="button" onClick={() => mark(b, "returned")} className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700"><RotateCcw className="h-3.5 w-3.5" /> Returned</button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <RegisterPrint reg={reg} bills={bills} biz={biz} />
    </AdminLayout>
  );
}

/* --------------------- the printed sheet (A4 landscape, like the paper register) --------------------- */
const NAVY = "#0B2A5B";
export function RegisterPrint({ reg, bills, biz }) {
  const rows = [...bills, ...Array.from({ length: Math.max(0, 10 - bills.length) }, () => null)];
  const th = "border border-[#0B2A5B] px-1.5 py-1.5 text-center text-[9.5px] font-bold text-white";
  const td = "border border-[#0B2A5B] px-1.5 py-1 align-top text-[9.5px]";
  return createPortal(
    <div className="reg-print-root" aria-hidden="true">
      <div style={{ fontFamily: "Arial, Helvetica, sans-serif", color: "#0F1B3D" }}>
        <div className="flex items-start justify-between pb-2" style={{ borderBottom: "3px solid #F5C400" }}>
          <span className="relative inline-block pr-3">
            <img src="/brand/docufast-logo.webp" alt="DocuFast India" className="block" style={{ height: 52 }} />
            <sup className="absolute right-0.5 top-[6px] text-[11px] font-bold" style={{ color: NAVY }}>™</sup>
          </span>
          <div className="text-center"><div className="text-[24px] font-bold" style={{ color: NAVY }}>DELIVERY REGISTER</div><div className="text-[11px] text-[#55627F]">Proof of Delivery – Receiver Acknowledgement</div></div>
          <div className="text-right text-[10.5px] leading-snug"><b style={{ color: NAVY }}>Prop. {biz.proprietor || "Syed Fayaz Ali"}</b><br />Mahabubnagar, Telangana<br />www.{String(biz.website || "docufastindia.com").replace(/^https?:\/\/(www\.)?/, "")}<br />{biz.email}<br />Mobile: {biz.phone}</div>
        </div>
        <table className="mt-3 w-full border-collapse text-[10.5px]" style={{ background: "#EEF2F8" }}><tbody><tr>
          <td className="border border-[#0B2A5B] px-2 py-1"><b style={{ color: NAVY }}>Register No.:</b> {reg.register_no}</td>
          <td className="border border-[#0B2A5B] px-2 py-1"><b style={{ color: NAVY }}>Delivery Date:</b> {fmtDate(reg.date)}</td>
          <td className="border border-[#0B2A5B] px-2 py-1"><b style={{ color: NAVY }}>Delivery Executive:</b> {reg.rider_name}{reg.rider_phone ? ` (${reg.rider_phone})` : ""}</td>
          <td className="border border-[#0B2A5B] px-2 py-1"><b style={{ color: NAVY }}>Vehicle No.:</b> {reg.vehicle_no || "______________"}</td>
        </tr></tbody></table>
        <table className="mt-3 w-full border-collapse" style={{ tableLayout: "fixed" }}>
          <colgroup><col style={{ width: "3.5%" }} /><col style={{ width: "9%" }} /><col style={{ width: "13%" }} /><col style={{ width: "16%" }} /><col style={{ width: "16%" }} /><col style={{ width: "5%" }} /><col style={{ width: "10%" }} /><col style={{ width: "9%" }} /><col style={{ width: "5.5%" }} /><col style={{ width: "13%" }} /></colgroup>
          <thead><tr style={{ background: NAVY }}>
            {["No.", "Docket / Ref No.", "Customer / Receiver", "Delivery Address", "Item / Service", "Qty / Pkts", "Received by (Name)", "Mobile No.", "Time", "Receiver Signature & Stamp"].map((h) => <th key={h} className={th}>{h}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((b, i) => (
              <tr key={i} style={{ height: 40, background: i % 2 ? "#FFF8E1" : "#fff" }}>
                <td className={td + " text-center"}>{i + 1}</td>
                <td className={td}>{b && <><b>{b.docket_no}</b><br /><span className="text-[8.5px] text-[#55627F]">Bill {b.invoice_number}</span></>}</td>
                <td className={td}>{b && <><b style={{ color: NAVY }}>{b.customer_company || b.customer_name}</b>{b.customer_phone && <><br />{b.customer_phone}</>}</>}</td>
                <td className={td}>{b?.customer_address}</td>
                <td className={td}>{b && <>{itemText(b)}<br /><b>{due(b) > 0 ? `Collect ${rupee2(due(b))}` : "Paid"}</b></>}</td>
                <td className={td} /><td className={td} /><td className={td} /><td className={td} /><td className={td} />
              </tr>
            ))}
          </tbody>
        </table>
        <table className="mt-4 w-full border-collapse text-[10.5px]"><tbody><tr style={{ height: 52 }}>
          <td className="w-1/3 border border-[#0B2A5B] px-2 py-1 align-top"><b style={{ color: NAVY }}>Total Deliveries: {bills.length}</b>{bills.some((b) => due(b) > 0) && <> · <b>To collect: {rupee2(bills.reduce((s, b) => s + due(b), 0))}</b></>}<div className="mt-4 text-[9.5px] text-[#55627F]">Delivered: ______ &nbsp; Pending / Returned: ______</div></td>
          <td className="w-1/3 border border-[#0B2A5B] px-2 py-1 align-top"><b style={{ color: NAVY }}>Delivery Executive Signature</b><div className="mt-6 text-[9.5px] text-[#55627F]">Name / Date</div></td>
          <td className="w-1/3 border border-[#0B2A5B] px-2 py-1 align-top"><b style={{ color: NAVY }}>Verified by – DocuFast India</b><div className="mt-6 text-[9.5px] text-[#55627F]">Authorised Signatory</div></td>
        </tr></tbody></table>
        <p className="mt-3 text-center text-[9px] italic" style={{ color: NAVY }}>DocuFast™ India • Documents Made Easy, Delivered To You. • The receiver confirms the parcel was received sealed and in good condition.</p>
      </div>
      <style>{`
        .reg-print-root { display: none; }
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          html, body { height: auto !important; background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body > *:not(.reg-print-root) { display: none !important; }
          .reg-print-root { display: block; }
          .reg-print-root tr { break-inside: avoid; }
          .reg-print-root thead { display: table-header-group; }
        }
      `}</style>
    </div>,
    document.body,
  );
}
