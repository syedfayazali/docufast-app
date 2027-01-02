import React, { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Tabs, SearchBox, Toolbar, Empty } from "@/components/admin/ui";
import { Package, Plus, GitMerge, Save } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaffAccess } from "@/lib/staffAccess";
import { dfAlert, dfConfirm } from "@/lib/dialog";
import { rupee, getBusiness } from "@/lib/biz";

// The counter's price list (from the old CRM's Products): price, government fees, GST rate, stock.
// Changing a price asks the Owner for approval when the person isn't allowed to manage prices.
const CATS = [["id_cards", "PAN, Aadhaar & ID cards"], ["passport", "Passport & police"], ["certificates", "Certificates & records"], ["business", "Business registrations"], ["legal", "Legal documents"], ["property", "Property documents"], ["abroad", "Abroad & attestation"], ["print_scan", "Printing & scanning"], ["design", "Typing, PDF & design"], ["digital", "Digital & bookings"], ["supplies", "Supplies"], ["other", "Other"], ["form_filling", "Form filling"], ["document_help", "Document help"], ["pdf_services", "PDF services"]];
const MAIN_CATS = CATS.slice(0, 12);
export const GROUPS = CATS;
const pkey = (n) => n.toLowerCase().replace(/a+dh+a+r/g, "aadhar").replace(/[^a-z0-9]/g, "");

export default function BizServices() {
  const { can, isOwner } = useStaffAccess();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("active");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  useEffect(() => { if (edit) window.scrollTo({ top: 0, behavior: "smooth" }); }, [edit?.id, !!edit]);

  const [biz, setBiz] = useState(null);
  useEffect(() => { getBusiness().then(setBiz); }, []);
  const saveBiz = async () => {
    const { error } = await supabase.from("biz_settings").upsert({ key: "business", value: biz });
    if (error) return dfAlert(error.message);
    dfAlert("Saved. New bills use these details.");
  };
  const load = () => supabase.from("biz_products").select("*").order("name").then(({ data }) => setRows(data || []));
  useEffect(() => { load(); }, []);
  const review = (rows || []).filter((r) => r.review_note);
  const [grp, setGrp] = useState("all");
  const order = (c) => { const i = CATS.findIndex((x) => x[0] === c); return i < 0 ? 99 : i; };
  const list = (tab === "review" ? review : (rows || []).filter((r) => (tab === "active" ? r.status === "active" : r.status !== "active")))
    .filter((r) => grp === "all" || r.category === grp)
    .filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => order(a.category) - order(b.category) || a.name.localeCompare(b.name));

  const save = async (r) => {
    const fees = (r.fees_text || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const m = s.match(/^(.*?)[\s:]*₹?\s*([\d.]+)$/); return m ? { name: m[1].trim() || "Government fee", amount: Number(m[2]) } : null; }).filter(Boolean);
    const patch = { name: r.name.trim(), category: r.category, price: Number(r.price) || 0, gst_rate: Number(r.gst_rate) || 0, hsn_code: r.hsn_code || null, application_fees: fees, status: r.status, unit: r.unit || "service" };
    const before = rows.find((x) => x.id === r.id);
    if (before && Number(before.price) !== patch.price && !isOwner) {
      const { error } = await supabase.from("staff_approvals").insert({ kind: "price_change", summary: `Change price of ${patch.name}: ${rupee(before.price)} → ${rupee(patch.price)}`, payload: { table: "biz_products", id: r.id, patch } });
      if (error) return dfAlert(error.message);
      setEdit(null); return dfAlert("Price changes need the Owner's OK. Your request is waiting for approval.");
    }
    const q2 = r.id ? supabase.from("biz_products").update(patch).eq("id", r.id) : supabase.from("biz_products").insert(patch);
    const { error } = await q2;
    if (error) return dfAlert(error.message);
    setEdit(null); load();
  };
  const merge = async (keep, drop) => {
    if (!(await dfConfirm(`Keep "${keep.name}" at ${rupee(keep.price)} and remove "${drop.name}" at ${rupee(drop.price)}? Old bills keep what they show; they now point to the one you keep.`))) return;
    const { error } = await supabase.rpc("biz_merge_products", { keep_id: keep.id, drop_id: drop.id });
    if (error) return dfAlert(error.message);
    load();
  };
  const clearReview = async (r) => { await supabase.from("biz_products").update({ review_note: null }).eq("id", r.id); load(); };
  const startEdit = (r) => setEdit({ ...r, fees_text: (r.application_fees || []).map((f) => `${f.name} ${f.amount}`).join(", ") });

  return (
    <AdminLayout title="Counter services and prices" subtitle="The price list for counter bills, by group. Prices are what the customer pays, government fees included." wide
      action={can("crm", "manage") && <button type="button" onClick={() => setEdit({ name: "", category: "other", price: 0, gst_rate: 0, status: "active", fees_text: "" })} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Add service</button>}>
      <Toolbar>
        <Tabs value={tab} onChange={setTab} items={[["active", "In use", rows?.filter((r) => r.status === "active").length], ["review", "Needs review", review.length], ["off", "Not in use", rows?.filter((r) => r.status !== "active").length], ...(can("setup", "manage") ? [["details", "Bill details"]] : [])]} />
        {tab !== "details" && <select aria-label="Group" value={grp} onChange={(e) => setGrp(e.target.value)} className="h-10 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-navy"><option value="all">All groups</option>{MAIN_CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        <SearchBox value={q} onChange={setQ} placeholder="Search services" />
      </Toolbar>
      {tab === "details" && biz && (
        <Card title="Details printed on every bill" subtitle="Leave GSTIN empty until you're GST-registered: bills then say INVOICE with no GST lines." className="mt-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {[["name", "Business name"], ["branch", "Branch name (big on every bill)"], ["tagline", "Tagline"], ["address", "Address"], ["phone", "Phone"], ["email", "Email"], ["website", "Website"], ["instagram", "Instagram"], ["upi_id", "UPI ID (for the QR on bills)"], ["upi_direct_id", "DocuFast Pay UPI ID (app payments, HDFC a/c 0052)"], ["upi_direct_mc", "DocuFast Pay merchant code (MCC from the Vyapar QR)"], ["upi_direct_tr", "DocuFast Pay QR reference (from the Vyapar QR)"], ["review_url", "Google review link (QR on paid bills)"], ["app_url", "App link (QR on paid bills if no review link)"], ["gstin", "GSTIN"]].map(([k, l]) => (
              <label key={k} className="flex flex-col gap-1 text-xs font-bold text-navy">{l}<input value={biz[k] || ""} onChange={(e) => setBiz({ ...biz, [k]: k === "gstin" ? e.target.value.toUpperCase() : e.target.value })} className="h-11 rounded-xl border border-border px-3 text-base" /></label>
            ))}
          </div>
          <div className="mt-3 flex justify-end"><button type="button" onClick={saveBiz} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Save className="h-4 w-4" /> Save details</button></div>
        </Card>
      )}
      {edit && (
        <Card title={edit.id ? `Edit ${edit.name}` : "Add a service"} className="mt-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-navy sm:col-span-2">Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className="h-11 rounded-xl border border-border px-3 text-base" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Group<select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} className="h-11 rounded-xl border border-border bg-white px-3">{MAIN_CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Customer price (₹), fees included<input inputMode="decimal" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} className="h-11 rounded-xl border border-border px-3 text-base" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Government / official fees inside the price (e.g. "NSDL fee 107")<input value={edit.fees_text} onChange={(e) => setEdit({ ...edit, fees_text: e.target.value })} className="h-11 rounded-xl border border-border px-3 text-base" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">GST % (0 until GST-registered)<input inputMode="decimal" value={edit.gst_rate} onChange={(e) => setEdit({ ...edit, gst_rate: e.target.value })} className="h-11 rounded-xl border border-border px-3 text-base" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">SAC/HSN<input value={edit.hsn_code || ""} onChange={(e) => setEdit({ ...edit, hsn_code: e.target.value })} className="h-11 rounded-xl border border-border px-3 text-base" /></label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">In use?<select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} className="h-11 rounded-xl border border-border bg-white px-3"><option value="active">Yes</option><option value="inactive">No, hide it</option></select></label>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setEdit(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-bold text-navy">Cancel</button>
            <button type="button" onClick={() => save(edit)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Save className="h-4 w-4" /> Save</button>
          </div>
        </Card>
      )}
      {tab !== "details" && <Card flush className="mt-3">
        {rows === null ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : list.length === 0 ? <Empty icon={Package} title="Nothing here" /> : (
          <ul className="divide-y divide-border">
            {list.map((r, i) => {
              const head = grp === "all" && tab !== "review" && (i === 0 || list[i - 1].category !== r.category);
              const fee = (r.application_fees || []).reduce((s, f) => s + Number(f.amount || 0), 0);
              const twins = r.review_note ? (rows || []).filter((o) => o.id !== r.id && pkey(o.name) === pkey(r.name)) : [];
              return (
                <React.Fragment key={r.id}>
                {head && <li className="bg-secondary/60 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-navy">{CATS.find((c) => c[0] === r.category)?.[1] || "Other"}</li>}
                <li className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div role={can("crm", "act") ? "button" : undefined} tabIndex={can("crm", "act") ? 0 : undefined} onClick={() => can("crm", "act") && startEdit(r)} className={`min-w-0 flex-1 ${can("crm", "act") ? "cursor-pointer" : ""}`}><p className="truncate text-sm font-bold text-navy">{r.name}</p><p className="text-xs text-muted-foreground">{CATS.find((c) => c[0] === r.category)?.[1] || "Other"}{fee ? ` · includes govt fee ${rupee(fee)}` : ""}{biz?.gstin && Number(r.gst_rate) ? ` · GST ${r.gst_rate}%` : ""}</p></div>
                    {r.review_note && <Badge tone="amber">Needs review</Badge>}
                    <span className="text-base font-extrabold tabular-nums text-navy">{rupee(r.price)}</span>
                    {can("crm", "act") && <button type="button" onClick={() => startEdit(r)} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">Edit</button>}
                  </div>
                  {r.review_note && (
                    <div className="mt-2 rounded-lg bg-[#FFF6DE] p-3 text-sm">
                      <p className="font-bold text-[#7A5200]">{r.review_note}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {can("crm", "manage") && twins.map((t) => <button key={t.id} type="button" onClick={() => merge(r, t)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy px-3 text-xs font-bold text-white"><GitMerge className="h-3.5 w-3.5" /> Keep this one ({rupee(r.price)}), remove {rupee(t.price)}</button>)}
                        {can("crm", "act") && <button type="button" onClick={() => clearReview(r)} className="h-9 rounded-lg border border-border bg-white px-3 text-xs font-bold text-navy">Both are right, keep both</button>}
                      </div>
                    </div>
                  )}
                </li>
                </React.Fragment>
              );
            })}
          </ul>
        )}
      </Card>}
    </AdminLayout>
  );
}
