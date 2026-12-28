import React, { useEffect, useMemo, useState } from "react";
import { Megaphone, Plus, Send, Trash2, X, ExternalLink } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Empty, Tabs } from "@/components/admin/ui";
import PickerSheet from "@/components/PickerSheet";
import { ButtonLoader } from "@/components/loaders";
import { backend } from "@/api/backend";
import { supabase } from "@/lib/supabase";
import { dfConfirm, dfAlert } from "@/lib/dialog";
import { sortServices } from "@/lib/catalog";
import { KINDS, EDUCATION, ROLES, fmtDay, daysLeft } from "@/lib/opportunities";

const blank = { kind: "job", title: "", authority: "", region: "Telangana", opens_on: "", last_date: "", who_text: "", min_age: "", max_age: "", education: [], roles: [], districts: "", official_url: "", service_id: "", body: "", required_docs: [], dates_checked: false };
const input = "h-11 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-gold";
const label = "mb-1 block text-xs font-bold text-navy";

function Chips({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value.includes(o)} onClick={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])}
          className={`h-9 rounded-lg border px-3 text-xs font-bold ${value.includes(o) ? "border-navy bg-navy text-white" : "border-input bg-white text-navy"}`}>{o}</button>
      ))}
    </div>
  );
}

async function api(body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/push-send", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Could not send.");
  return j;
}

export default function AdminUpdates() {
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState("live");
  const [edit, setEdit] = useState(null);       // the form's values, or null
  const [services, setServices] = useState([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [docName, setDocName] = useState("");

  const load = () => backend.entities.Opportunity.list("-created_at", 200).then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); backend.entities.Service.list("display_order", 500).then((r) => setServices(sortServices(r.filter((s) => s.active !== false)))).catch(() => {}); }, []);
  const svcOptions = useMemo(() => [{ value: "", label: "No service — customers ask on WhatsApp" }, ...services.map((s) => ({ value: s.id, label: `${s.name} · ₹${(s.service_charge || 0) + (s.other_charges || 0)}`, group: s.category }))], [services]);
  const svcName = (id) => services.find((s) => s.id === id)?.name;

  const shown = (rows || []).filter((o) => tab === "live" ? o.status === "published" && daysLeft(o) >= 0 : tab === "draft" ? o.status === "draft" : o.status === "archived" || (o.status === "published" && daysLeft(o) < 0));
  const set = (k) => (v) => setEdit((e) => ({ ...e, [k]: v }));

  const save = async (publish) => {
    setErr("");
    const e = edit;
    if (e.title.trim().length < 3) return setErr("Write a title.");
    if (!e.last_date) return setErr("Add the last date.");
    if (!/^https:\/\//.test(e.official_url.trim())) return setErr("Add the official notice link (starts with https://).");
    if (publish && !e.dates_checked) return setErr("Tick that you checked the dates against the official notice.");
    const row = {
      kind: e.kind, title: e.title.trim(), authority: e.authority.trim() || null, region: e.region.trim() || null,
      opens_on: e.opens_on || null, last_date: e.last_date, who_text: e.who_text.trim() || null,
      min_age: e.min_age === "" ? null : Number(e.min_age), max_age: e.max_age === "" ? null : Number(e.max_age),
      education: e.education, roles: e.roles, districts: e.districts.split(",").map((x) => x.trim()).filter(Boolean),
      official_url: e.official_url.trim(), service_id: e.service_id || null, body: e.body.trim() || null,
      required_docs: e.required_docs, dates_checked: !!e.dates_checked,
      status: publish ? "published" : (e.status === "published" ? "published" : "draft"),
      ...(publish && e.status !== "published" ? { published_at: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    };
    setBusy(publish ? "publish" : "save");
    try {
      const saved = e.id ? await backend.entities.Opportunity.update(e.id, row) : await backend.entities.Opportunity.create(row);
      setEdit(null); await load();
      if (publish && !saved.notified_at && (await dfConfirm(`"${saved.title}" is live.\nSend a notification to customers it fits?`, { ok: "Notify matching customers" }))) await notify(saved);
    } catch (x) { setErr(x.message || "Could not save."); }
    finally { setBusy(""); }
  };
  const notify = async (o) => {
    setBusy("notify-" + o.id);
    try {
      const j = await api({ type: "opportunity", id: o.id });
      dfAlert(`Sent to ${j.reached} of ${j.users} matching ${j.users === 1 ? "customer" : "customers"}.\nThe rest have not turned on notifications.`);
      load();
    } catch (x) { dfAlert(x.message); }
    finally { setBusy(""); }
  };
  const archive = async (o) => {
    if (!(await dfConfirm(`Take "${o.title}" down?\nCustomers will no longer see it.`, { ok: "Take down" }))) return;
    await backend.entities.Opportunity.update(o.id, { status: "archived" }).catch((x) => dfAlert(x.message)); load();
  };
  const remove = async (o) => {
    if (!(await dfConfirm(`Delete the draft "${o.title}"?`, { ok: "Delete" }))) return;
    await backend.entities.Opportunity.delete(o.id).catch((x) => dfAlert(x.message)); load();
  };
  const open = (o) => { setErr(""); setEdit(o ? { ...blank, ...o, opens_on: o.opens_on || "", min_age: o.min_age ?? "", max_age: o.max_age ?? "", districts: (o.districts || []).join(", "), service_id: o.service_id || "", body: o.body || "", authority: o.authority || "", region: o.region || "", who_text: o.who_text || "" } : { ...blank }); };

  return (
    <AdminLayout wide title="Updates" subtitle="Jobs, scholarships, exams and schemes for customers. Each one links to the official notice and hides itself after the last date.">
      {!edit ? (
        <Card title="Posts" action={<button onClick={() => open(null)} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gold px-4 text-sm font-bold text-navy"><Plus className="h-4 w-4" />New update</button>}>
          <Tabs value={tab} onChange={setTab} items={[["live", "Live"], ["draft", "Drafts"], ["closed", "Closed"]].map(([v, l]) => [v, l, (rows || []).filter((o) => v === "live" ? o.status === "published" && daysLeft(o) >= 0 : v === "draft" ? o.status === "draft" : o.status === "archived" || (o.status === "published" && daysLeft(o) < 0)).length])} />
          <div className="mt-3 divide-y divide-border">
            {rows === null ? <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
              : shown.length === 0 ? <Empty icon={Megaphone} title={tab === "live" ? "Nothing live" : tab === "draft" ? "No drafts" : "Nothing closed yet"} text="Post a job, scholarship, exam or scheme from its official notice." />
              : shown.map((o) => (
                <div key={o.id} className="py-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-navy">{o.title}<Badge tone="slate">{KINDS[o.kind]?.label}</Badge></p>
                    <p className="text-xs text-muted-foreground">Last date {fmtDay(o.last_date)}{o.status === "published" && daysLeft(o) >= 0 ? ` · ${daysLeft(o)} days left` : ""}{o.service_id ? ` · ${svcName(o.service_id) || "service"}` : ""}{o.notified_at ? ` · notified ${o.notified_users || 0}` : ""}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                  <a href={o.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-bold text-navy"><ExternalLink className="h-3.5 w-3.5" />Notice</a>
                  <button onClick={() => open(o)} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">Edit</button>
                  {o.status === "published" && daysLeft(o) >= 0 && !o.notified_at && <button disabled={!!busy} onClick={() => notify(o)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-navy px-3 text-xs font-bold text-white">{busy === "notify-" + o.id ? <ButtonLoader>Sending…</ButtonLoader> : <><Send className="h-3.5 w-3.5" />Notify</>}</button>}
                  {o.status === "published" && <button onClick={() => archive(o)} className="h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600">Take down</button>}
                  {o.status === "draft" && <button onClick={() => remove(o)} aria-label="Delete draft" className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600"><Trash2 className="h-4 w-4" /></button>}
                  </div>
                </div>
              ))}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="min-w-0 space-y-4 lg:col-span-3">
            <Card title={edit.id ? "Edit update" : "New update"} action={<button onClick={() => setEdit(null)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg border border-border"><X className="h-4 w-4" /></button>}>
              <div className="space-y-3">
                <div><span className={label}>Type</span>
                  <div className="grid grid-cols-4 gap-1.5">{Object.entries(KINDS).map(([k, v]) => <button key={k} type="button" onClick={() => set("kind")(k)} className={`h-10 rounded-xl border text-xs font-bold ${edit.kind === k ? "border-navy bg-navy text-white" : "border-input bg-white text-navy"}`}>{v.label}</button>)}</div></div>
                <div><label className={label} htmlFor="u-title">Title *</label><input id="u-title" className={input} maxLength={140} value={edit.title} onChange={(e) => set("title")(e.target.value)} placeholder="e.g. Police constable recruitment" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={label} htmlFor="u-auth">Who is hiring / giving it</label><input id="u-auth" className={input} value={edit.authority} onChange={(e) => set("authority")(e.target.value)} placeholder="Recruitment board" /></div>
                  <div><label className={label} htmlFor="u-region">Where</label><input id="u-region" className={input} value={edit.region} onChange={(e) => set("region")(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={label} htmlFor="u-open">Applications open</label><input id="u-open" type="date" className={input} value={edit.opens_on} onChange={(e) => set("opens_on")(e.target.value)} /></div>
                  <div><label className={label} htmlFor="u-last">Last date *</label><input id="u-last" type="date" className={input} value={edit.last_date} onChange={(e) => set("last_date")(e.target.value)} /></div>
                </div>
                <div><label className={label} htmlFor="u-url">Official notice link *</label><input id="u-url" className={input} value={edit.official_url} onChange={(e) => set("official_url")(e.target.value)} placeholder="https://…" /></div>
                <div><label className={label} htmlFor="u-who">Who can apply (shown to customers)</label><input id="u-who" className={input} value={edit.who_text} onChange={(e) => set("who_text")(e.target.value)} placeholder="10th or Inter pass, age 18–25" /></div>
                <div><label className={label} htmlFor="u-body">More details (optional)</label><textarea id="u-body" rows={3} className="w-full rounded-xl border border-input bg-white px-3 py-2 text-sm outline-none focus:border-gold" value={edit.body} onChange={(e) => set("body")(e.target.value)} /></div>
                <div><span className={label}>DocuFast service that applies for them</span><PickerSheet title="Linked service" placeholder="Choose a service" value={edit.service_id} onChange={set("service_id")} options={svcOptions} /></div>
              </div>
            </Card>
            <Card title="Required documents" subtitle="Customers see each one as Ready (in My Documents) or with a Get it button when you link a service.">
              <div className="space-y-2">
                {edit.required_docs.map((d, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2.5">
                    <span className="min-w-0 flex-1 text-sm font-bold text-navy">{d.name}</span>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><input type="checkbox" checked={!!d.office} onChange={(e) => set("required_docs")(edit.required_docs.map((x, j) => (j === i ? { ...x, office: e.target.checked, service_id: e.target.checked ? null : x.service_id } : x)))} />Done at office</label>
                    {!d.office && <div className="w-full sm:w-64"><PickerSheet title={`"Get it" for ${d.name}`} placeholder="We provide it? Link a service" value={d.service_id || ""} onChange={(v) => set("required_docs")(edit.required_docs.map((x, j) => (j === i ? { ...x, service_id: v || null } : x)))} options={[{ value: "", label: "Not provided by us" }, ...svcOptions.slice(1)]} /></div>}
                    <button type="button" onClick={() => set("required_docs")(edit.required_docs.filter((_, j) => j !== i))} aria-label={`Remove ${d.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg border border-border"><X className="h-4 w-4" /></button>
                  </div>
                ))}
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = docName.trim(); if (n) { set("required_docs")([...edit.required_docs, { name: n }]); setDocName(""); } }}>
                  <input className={input} value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="e.g. Caste certificate" />
                  <button className="h-11 shrink-0 rounded-xl border border-navy px-4 text-sm font-bold text-navy">Add</button>
                </form>
                <div className="flex flex-wrap gap-1.5">{["Aadhaar card", "10th memo", "Inter memo", "Caste certificate", "Income certificate", "Residence certificate", "Photo and signature"].filter((n) => !edit.required_docs.some((d) => d.name === n)).map((n) => <button key={n} type="button" onClick={() => set("required_docs")([...edit.required_docs, n === "Photo and signature" ? { name: n, office: true } : { name: n }])} className="h-8 rounded-lg bg-secondary px-2.5 text-xs font-semibold text-navy">+ {n}</button>)}</div>
              </div>
            </Card>
          </div>
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <Card title="Who it fits" subtitle="Used for “For you” and to pick who gets the notification. Leave blank for anyone.">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={label} htmlFor="u-min">Min age</label><input id="u-min" type="number" min="0" max="100" className={input} value={edit.min_age} onChange={(e) => set("min_age")(e.target.value)} /></div>
                  <div><label className={label} htmlFor="u-max">Max age</label><input id="u-max" type="number" min="0" max="100" className={input} value={edit.max_age} onChange={(e) => set("max_age")(e.target.value)} /></div>
                </div>
                <div><span className={label}>Lowest education needed</span><Chips options={EDUCATION} value={edit.education} onChange={set("education")} /></div>
                <div><span className={label}>For</span><Chips options={ROLES} value={edit.roles} onChange={set("roles")} /></div>
                <div><label className={label} htmlFor="u-dist">Districts (comma separated, blank = all)</label><input id="u-dist" className={input} value={edit.districts} onChange={(e) => set("districts")(e.target.value)} /></div>
              </div>
            </Card>
            <Card title="Go live">
              <label className="flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={!!edit.dates_checked} onChange={(e) => set("dates_checked")(e.target.checked)} />I checked the title, dates and rules against the official notice.</label>
              {err && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{err}</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button disabled={!!busy} onClick={() => save(false)} className="h-11 rounded-xl border border-border text-sm font-bold text-navy">{busy === "save" ? <ButtonLoader>Saving…</ButtonLoader> : edit.status === "published" ? "Save changes" : "Save draft"}</button>
                {edit.status !== "published" && <button disabled={!!busy} onClick={() => save(true)} className="h-11 rounded-xl bg-gold text-sm font-bold text-navy">{busy === "publish" ? <ButtonLoader>Publishing…</ButtonLoader> : "Publish"}</button>}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">It hides itself after the last date. After publishing you can notify customers it fits, once.</p>
            </Card>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
