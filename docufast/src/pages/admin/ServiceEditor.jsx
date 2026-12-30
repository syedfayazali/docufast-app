import React, { useEffect, useMemo, useState } from "react";
import { Plus, Search, X, Check, Trash2, Eye, EyeOff, ArrowUp, ArrowDown, Pencil, ExternalLink } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { backend } from "@/api/backend";
import { supabase } from "@/lib/supabase";
import { DocSpinner, SkeletonList } from "@/components/loaders";
import { dfConfirm } from "@/lib/dialog";
import { categoryMeta, refreshCategories, sortServices, setCategoryRows } from "@/lib/catalog";
import useBackClose from "@/lib/useBackClose";
import { Tabs } from "@/components/admin/ui";
import { cn } from "@/lib/utils";

const EMPTY = {
  name: "", category: "", short_description: "", description: "",
  government_fee: 0, service_charge: 0, other_charges: 0, other_charges_note: "", processing_info: "",
  appointment_required: false, needs_address: false, active: true, display_order: 0,
  requirements: "", eligibility: "", official_url: "",
  name_te: "", short_description_te: "", description_te: "", requirements_te: "", eligibility_te: "", processing_info_te: "", other_charges_note_te: "",
};
const TE_FIELDS = ["name_te", "short_description_te", "description_te", "eligibility_te", "processing_info_te", "other_charges_note_te"];
const rupees = (n) => `₹${(Number(n) || 0).toLocaleString("en-IN")}`;
const pays = (s) => (Number(s.service_charge) || 0) + (Number(s.other_charges) || 0);
const lines = (v) => String(v || "").split("\n").map((r) => r.trim()).filter(Boolean);

/**
 * Services & prices: the one place prices and categories are kept.
 * The app, the website price lists, and the WhatsApp/Instagram bots all read from these tables.
 */
export default function ServiceEditor() {
  const [view, setView] = useState("services");
  const [services, setServices] = useState(null);
  const [cats, setCats] = useState(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [showHidden, setShowHidden] = useState(true);
  const [editing, setEditing] = useState(null); // service being edited, or {} for new
  const [toast, setToast] = useState("");

  const load = async () => {
    const [s, c] = await Promise.all([
      backend.entities.Service.list("display_order", 1000).catch(() => []),
      backend.entities.Category.list("display_order", 200).catch(() => []),
    ]);
    const sortedCats = [...c].sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));
    setCategoryRows(sortedCats);
    setCats(sortedCats);
    setServices(sortServices(s));
  };
  useEffect(() => { load(); }, []);
  const say = (m) => { setToast(m); setTimeout(() => setToast(""), 2600); };

  const catNames = (cats || []).map((c) => c.name);
  const orphanCats = [...new Set((services || []).map((s) => s.category))].filter((c) => c && !catNames.includes(c));
  const shown = (services || []).filter((s) =>
    (cat === "All" || s.category === cat) && (showHidden || s.active) &&
    (!q || [s.name, s.name_te, s.short_description, s.category].filter(Boolean).join(" ").toLowerCase().includes(q.toLowerCase())));
  const liveCount = (services || []).filter((s) => s.active).length;

  const toggleActive = async (s) => {
    setServices((all) => all.map((x) => (x.id === s.id ? { ...x, active: !s.active } : x)));
    try { await backend.entities.Service.update(s.id, { active: !s.active }); say(s.active ? `${s.name} is hidden` : `${s.name} is live`); }
    catch (e) { say(e.message); load(); }
  };

  return (
    <AdminLayout
      wide
      title="Services & prices"
      subtitle="One list for the app, the website, WhatsApp and Instagram. A change here shows everywhere."
      action={view === "services" && (
        <button type="button" onClick={() => setEditing({})} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white">
          <Plus className="h-4 w-4" /> Add service
        </button>
      )}
    >
      <Tabs className="mb-4 sm:inline-flex" value={view} onChange={setView} items={[
        ["services", "Services", services ? `${liveCount} live` : null],
        ["categories", "Categories", cats ? cats.filter((c) => c.active).length : null],
      ]} />

      {view === "services" ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 shadow-card">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" className="w-full bg-transparent text-sm outline-none" />
              {q && <button type="button" onClick={() => setQ("")} aria-label="Clear"><X className="h-4 w-4 text-muted-foreground" /></button>}
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-xs font-semibold text-navy shadow-card">
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--navy))]" /> Show hidden
            </label>
          </div>
          <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {["All", ...catNames, ...orphanCats].map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold", cat === c ? "border-navy bg-navy text-white" : "border-border bg-white text-navy")}>
                {c} <span className="opacity-60">{c === "All" ? (services || []).length : (services || []).filter((s) => s.category === c).length}</span>
              </button>
            ))}
          </div>

          {!services ? <SkeletonList count={5} /> : shown.length === 0 ? (
            <p className="rounded-2xl border border-border bg-white p-6 text-center text-sm text-muted-foreground">No services match.</p>
          ) : (
            <>
              {/* Computer: table */}
              <div className="hidden overflow-hidden rounded-2xl border border-border bg-white shadow-card md:block">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/60 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Service</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5 text-right">Our charge</th>
                      <th className="px-3 py-2.5 text-right">Other</th>
                      <th className="px-3 py-2.5 text-right">Customer pays</th>
                      <th className="px-3 py-2.5 text-right">Official fee</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s) => (
                      <tr key={s.id} className={cn("border-t border-border hover:bg-secondary/40", !s.active && "text-muted-foreground")}>
                        <td className="max-w-[320px] px-4 py-2.5">
                          <button type="button" onClick={() => setEditing(s)} className="block w-full truncate text-left font-semibold text-navy hover:underline">{s.name}</button>
                          {s.name_te && <span className="block truncate text-[11px] text-muted-foreground">{s.name_te}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-xs">{s.category}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{rupees(s.service_charge)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{Number(s.other_charges) > 0 ? rupees(s.other_charges) : "—"}</td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-navy">{rupees(pays(s))}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{Number(s.government_fee) > 0 ? rupees(s.government_fee) : "—"}</td>
                        <td className="px-3 py-2.5"><StatusPill on={s.active} onClick={() => toggleActive(s)} /></td>
                        <td className="px-3 py-2.5 text-right">
                          <button type="button" onClick={() => setEditing(s)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-navy hover:bg-secondary" aria-label={`Edit ${s.name}`}><Pencil className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Phone: cards */}
              <div className="space-y-2 md:hidden">
                {shown.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-card">
                    <button type="button" onClick={() => setEditing(s)} className="min-w-0 flex-1 text-left">
                      <p className={cn("truncate text-sm font-bold", s.active ? "text-navy" : "text-muted-foreground")}>{s.name}</p>
                      <p className="text-[11px] text-muted-foreground">{s.category}</p>
                      <p className="mt-0.5 text-xs font-bold text-navy">{rupees(pays(s))}{Number(s.other_charges) > 0 && <span className="font-normal text-muted-foreground"> ({rupees(s.service_charge)} + {rupees(s.other_charges)})</span>}</p>
                    </button>
                    <StatusPill on={s.active} onClick={() => toggleActive(s)} />
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <Categories cats={cats} services={services || []} reload={load} say={say} />
      )}

      {editing && (
        <ServiceForm
          service={editing}
          categories={[...catNames, ...orphanCats]}
          onClose={() => setEditing(null)}
          onSaved={(m) => { setEditing(null); say(m); load(); }}
        />
      )}
      {toast && <div className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-navy px-4 py-2 text-xs font-bold text-white shadow-lg lg:bottom-8">{toast}</div>}
    </AdminLayout>
  );
}

function StatusPill({ on, onClick }) {
  return (
    <button type="button" onClick={onClick} title={on ? "Live: tap to hide" : "Hidden: tap to show"}
      className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold", on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>
      {on ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{on ? "Live" : "Hidden"}
    </button>
  );
}

/** Add or edit one service, in a side panel (full screen on a phone). */
function ServiceForm({ service, categories, onClose, onSaved }) {
  const isNew = !service.id;
  const [form, setForm] = useState(() => ({
    ...EMPTY, ...service,
    category: service.category || categories[0] || "",
    requirements: (service.requirements || []).join("\n"),
    requirements_te: (service.requirements_te || []).join("\n"),
    ...Object.fromEntries(TE_FIELDS.map((k) => [k, service[k] || ""])),
    pay_after_review: !!service.pay_after_review,
  }));
  // Each requirement line is a document to upload (default), a detail to type, or something for the office.
  const [kinds, setKinds] = useState(() => {
    const k = {};
    (service.details_needed || []).forEach((x) => { k[x.trim()] = "type"; });
    (service.bring_items || []).forEach((x) => { k[x.trim()] = "office"; });
    return k;
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [te, setTe] = useState(false);
  useBackClose(true, onClose);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const total = pays(form);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    const url = String(form.official_url || "").trim();
    if (url && !/^https:\/\/[^\s/]+\.[^\s/]+/i.test(url)) return setErr("Official link must be a full website address starting with https://");
    if (Number(form.service_charge) < 0 || Number(form.other_charges) < 0) return setErr("Prices can't be below zero.");
    if (Number(form.other_charges) > 0 && !String(form.other_charges_note || "").trim()) return setErr("Say what the Other charge is for (customers see it).");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(), category: form.category, short_description: form.short_description.trim(), description: form.description,
        government_fee: Number(form.government_fee) || 0, service_charge: Number(form.service_charge) || 0, other_charges: Number(form.other_charges) || 0,
        other_charges_note: Number(form.other_charges) > 0 ? String(form.other_charges_note).trim() : null,
        processing_info: form.processing_info, appointment_required: !!form.appointment_required, needs_address: !!form.needs_address, active: !!form.active,
        display_order: Number(form.display_order) || 0, requirements: lines(form.requirements), eligibility: form.eligibility, official_url: url,
        ...Object.fromEntries(TE_FIELDS.map((k) => [k, String(form[k] || "").trim() || null])),
        requirements_te: lines(form.requirements_te).length ? lines(form.requirements_te) : null,
        details_needed: lines(form.requirements).filter((x) => kinds[x] === "type"),
        bring_items: lines(form.requirements).filter((x) => kinds[x] === "office"),
        pay_after_review: !!form.pay_after_review,
      };
      if (isNew) await backend.entities.Service.create(payload); else await backend.entities.Service.update(service.id, payload);
      onSaved(isNew ? "Service added" : "Saved. The app, website and bots now show this.");
    } catch (e2) {
      setErr(e2.message || "Could not save.");
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!(await dfConfirm(`Delete "${service.name}" for good?\nOld orders keep their details. To take it off the app for now, use Hide instead.`, { ok: "Delete", danger: true }))) return;
    try { await backend.entities.Service.delete(service.id); onSaved("Service deleted"); } catch (e) { setErr(e.message); }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="min-w-0">
            <h2 className="truncate font-heading text-lg font-extrabold text-navy">{isNew ? "Add a service" : service.name}</h2>
            <p className="text-xs text-muted-foreground">Customer pays <b className="text-navy">{rupees(total)}</b>{Number(form.government_fee) > 0 && <> · official fee {rupees(form.government_fee)} paid to the department</>}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-navy"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <Section title="Basics">
            <Field label="Service name" value={form.name} onChange={(v) => set("name", v)} required />
            <div>
              <Label>Category</Label>
              <select value={form.category} onChange={(e) => set("category", e.target.value)} className={inputCls}>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <Field label="Short line (shown under the name)" value={form.short_description} onChange={(v) => set("short_description", v)} required />
            <Area label="Full description" value={form.description} onChange={(v) => set("description", v)} rows={3} />
          </Section>

          <Section title="Price" note="Customers pay you Our charge + Other. The official fee is only shown; they pay it to the department.">
            <div className="grid grid-cols-3 gap-2">
              <NumField label="Our charge ₹" value={form.service_charge} onChange={(v) => set("service_charge", v)} />
              <NumField label="Other ₹" value={form.other_charges} onChange={(v) => set("other_charges", v)} />
              <NumField label="Official fee ₹" value={form.government_fee} onChange={(v) => set("government_fee", v)} />
            </div>
            {Number(form.other_charges) > 0 && <Field label="What is Other for? (e.g. PVC card printing and delivery)" value={form.other_charges_note || ""} onChange={(v) => set("other_charges_note", v)} />}
          </Section>

          <Section title="Documents and details">
            <Area label="What the customer needs (one per line)" value={form.requirements} onChange={(v) => set("requirements", v)} rows={4} />
            {lines(form.requirements).length > 0 && (
              <div className="rounded-xl border border-border p-2.5">
                <p className="mb-1.5 text-[11px] font-semibold text-muted-foreground">How the customer gives each one</p>
                <ul className="space-y-1.5">
                  {lines(form.requirements).map((x) => (
                    <li key={x} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 text-foreground">{x}</span>
                      <select value={kinds[x] || "upload"} onChange={(e) => setKinds((k) => ({ ...k, [x]: e.target.value }))} className="shrink-0 rounded-lg border border-border bg-white px-2 py-1 text-[11px] font-semibold text-navy">
                        <option value="upload">Upload</option>
                        <option value="type">Type in form</option>
                        <option value="office">At the office</option>
                      </select>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Field label="Who can apply" value={form.eligibility} onChange={(v) => set("eligibility", v)} />
            <Field label="Processing time" value={form.processing_info} onChange={(v) => set("processing_info", v)} />
            <Field label="Official website (https://…) — needed for government services" value={form.official_url} onChange={(v) => set("official_url", v)} />
            {form.official_url && /^https:\/\//.test(form.official_url) && <a href={form.official_url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-navy underline">Open link <ExternalLink className="h-3 w-3" /></a>}
          </Section>

          <Section title="Telugu" note="Optional. Shown when a customer picks Telugu; English is used for anything left empty.">
            {!te && !form.name_te ? (
              <button type="button" onClick={() => setTe(true)} className="rounded-xl border border-dashed border-border px-3 py-2 text-xs font-bold text-navy">+ Add Telugu text</button>
            ) : (
              <>
                <Field label="Name in Telugu" value={form.name_te} onChange={(v) => set("name_te", v)} />
                <Field label="Short line in Telugu" value={form.short_description_te} onChange={(v) => set("short_description_te", v)} />
                <Area label="Description in Telugu" value={form.description_te} onChange={(v) => set("description_te", v)} rows={2} />
                <Area label="Documents in Telugu (one per line)" value={form.requirements_te} onChange={(v) => set("requirements_te", v)} rows={3} />
                <Field label="Who can apply (Telugu)" value={form.eligibility_te} onChange={(v) => set("eligibility_te", v)} />
                <Field label="Processing time (Telugu)" value={form.processing_info_te} onChange={(v) => set("processing_info_te", v)} />
                {Number(form.other_charges) > 0 && <Field label="Other charge note (Telugu)" value={form.other_charges_note_te} onChange={(v) => set("other_charges_note_te", v)} />}
              </>
            )}
          </Section>

          <Section title="Showing">
            <Check2 label="Live in the app, website and bots" checked={form.active} onChange={(v) => set("active", v)} />
            <Check2 label="Needs an office appointment" checked={form.appointment_required} onChange={(v) => set("appointment_required", v)} />
            <Check2 label="Check first, payment after (customer pays only when you press Ask for payment)" checked={form.pay_after_review} onChange={(v) => set("pay_after_review", v)} />
            <Check2 label="Ask for the customer's address (we post or return something, e.g. PVC card, attested originals)" checked={form.needs_address} onChange={(v) => set("needs_address", v)} />
            <NumField label="Position in its category (lower comes first)" value={form.display_order} onChange={(v) => set("display_order", v)} />
          </Section>

          {!isNew && (
            <button type="button" onClick={remove} className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600"><Trash2 className="h-3.5 w-3.5" /> Delete this service</button>
          )}
        </div>

        <div className="border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {err && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{err}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground">Cancel</button>
            <button type="submit" disabled={saving} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {saving ? <DocSpinner className="h-4 w-4" /> : <Check className="h-4 w-4" />} {isNew ? "Add service" : "Save changes"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** Categories: order, names (English and Telugu), short line, show/hide, add, rename, delete when empty. */
function Categories({ cats, services, reload, say }) {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const count = useMemo(() => Object.fromEntries((cats || []).map((c) => [c.name, services.filter((s) => s.category === c.name).length])), [cats, services]);
  if (!cats) return <SkeletonList count={4} />;
  const after = async (m) => { await reload(); await refreshCategories(backend); say(m); };

  const add = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    if (cats.some((c) => c.name.toLowerCase() === name.toLowerCase())) return say("That category already exists");
    setBusy(true);
    try {
      await backend.entities.Category.create({ name, display_order: Math.max(0, ...cats.map((c) => Number(c.display_order) || 0)) + 1, active: true });
      setNewName(""); await after(`${name} added`);
    } catch (err) { say(err.message); } finally { setBusy(false); }
  };
  const move = async (i, d) => {
    const j = i + d;
    if (j < 0 || j >= cats.length) return;
    const list = [...cats]; [list[i], list[j]] = [list[j], list[i]];
    setBusy(true);
    try { await Promise.all(list.map((c, k) => (Number(c.display_order) !== k + 1 ? backend.entities.Category.update(c.id, { display_order: k + 1 }) : null))); await after("Order saved"); }
    catch (err) { say(err.message); } finally { setBusy(false); }
  };
  const toggle = async (c) => {
    try { await backend.entities.Category.update(c.id, { active: !c.active }); await after(c.active ? `${c.name} hidden` : `${c.name} shown`); } catch (err) { say(err.message); }
  };
  const remove = async (c) => {
    if (count[c.name]) return say(`Move or delete its ${count[c.name]} services first`);
    if (!(await dfConfirm(`Delete the category "${c.name}"?`, { ok: "Delete", danger: true }))) return;
    try { await backend.entities.Category.delete(c.id); await after("Category deleted"); } catch (err) { say(err.message); }
  };

  return (
    <div className="space-y-3">
      <form onSubmit={add} className="flex gap-2">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New category name" className={cn(inputCls, "flex-1")} />
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-60"><Plus className="h-4 w-4" /> Add</button>
      </form>
      <p className="text-xs text-muted-foreground">The order here is the order on the app home, the services page, the website and the WhatsApp menu. Hidden categories and their services are not shown to customers in the menus.</p>
      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
        {cats.map((c, i) => {
          const { icon: Icon, color } = categoryMeta(c.name);
          return (
            <div key={c.id} className={cn("flex items-center gap-3 px-3 py-3", i && "border-t border-border", !c.active && "opacity-60")}>
              <div className="flex flex-col">
                <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Move up" className="text-muted-foreground disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" disabled={busy || i === cats.length - 1} onClick={() => move(i, 1)} aria-label="Move down" className="text-muted-foreground disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              </div>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></span>
              <button type="button" onClick={() => setEdit(c)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-bold text-navy">{c.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{c.name_te ? `${c.name_te} · ` : ""}{count[c.name] || 0} services{c.blurb ? ` · ${c.blurb}` : ""}</span>
              </button>
              <StatusPill on={c.active} onClick={() => toggle(c)} />
              <button type="button" onClick={() => setEdit(c)} aria-label={`Edit ${c.name}`} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-navy"><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => remove(c)} aria-label={`Delete ${c.name}`} className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            </div>
          );
        })}
      </div>
      {edit && <CategoryForm cat={edit} taken={cats.filter((x) => x.id !== edit.id).map((x) => x.name.toLowerCase())} onClose={() => setEdit(null)} onSaved={async (m) => { setEdit(null); await after(m); }} />}
    </div>
  );
}

function CategoryForm({ cat, taken, onClose, onSaved }) {
  const [f, setF] = useState({ name: cat.name, name_te: cat.name_te || "", blurb: cat.blurb || "" });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  useBackClose(true, onClose);
  const save = async (e) => {
    e.preventDefault();
    const name = f.name.trim();
    if (!name) return setErr("Name can't be empty.");
    if (taken.includes(name.toLowerCase())) return setErr("Another category has this name.");
    setSaving(true);
    try {
      if (name !== cat.name) {
        // Rename: move its services too, so nothing is left in the old name.
        const { error } = await supabase.from("services").update({ category: name }).eq("category", cat.name);
        if (error) throw error;
      }
      await backend.entities.Category.update(cat.id, { name, name_te: f.name_te.trim() || null, blurb: f.blurb.trim() || null });
      onSaved(name !== cat.name ? `Renamed to ${name}` : "Saved");
    } catch (e2) { setErr(e2.message); setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <h2 className="font-heading text-lg font-extrabold text-navy">Edit category</h2>
        <Field label="Name (English)" value={f.name} onChange={(v) => setF({ ...f, name: v })} required />
        {f.name.trim() !== cat.name && <p className="-mt-1 text-[11px] text-amber-700">Its services move to the new name too.</p>}
        <Field label="Name in Telugu (WhatsApp and app in Telugu)" value={f.name_te} onChange={(v) => setF({ ...f, name_te: v })} />
        <Field label="Short line (e.g. New, renewal, Tatkal, PCC)" value={f.blurb} onChange={(v) => setF({ ...f, blurb: v })} />
        {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{err}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground">Cancel</button>
          <button type="submit" disabled={saving} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy py-2.5 text-sm font-bold text-white disabled:opacity-60">{saving ? <DocSpinner className="h-4 w-4" /> : <Check className="h-4 w-4" />} Save</button>
        </div>
      </form>
    </div>
  );
}

const inputCls = "w-full rounded-xl border border-input bg-white px-3 py-2.5 text-sm outline-none focus:border-gold";
function Section({ title, note, children }) {
  return (
    <section className="space-y-3">
      <div><h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>{note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}</div>
      {children}
    </section>
  );
}
function Label({ children }) { return <label className="mb-1 block text-xs font-semibold text-foreground">{children}</label>; }
function Field({ label, value, onChange, required }) {
  return <div><Label>{label}{required && <span className="text-gold">*</span>}</Label><input value={value ?? ""} onChange={(e) => onChange(e.target.value)} required={required} className={inputCls} /></div>;
}
function NumField({ label, value, onChange }) {
  return <div><Label>{label}</Label><input type="number" min="0" inputMode="numeric" value={value ?? 0} onChange={(e) => onChange(e.target.value)} className={inputCls} /></div>;
}
function Area({ label, value, onChange, rows = 3 }) {
  return <div><Label>{label}</Label><textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} rows={rows} className={inputCls} /></div>;
}
function Check2({ label, checked, onChange }) {
  return <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--gold))]" />{label}</label>;
}
