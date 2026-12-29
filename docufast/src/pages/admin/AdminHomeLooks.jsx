import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Search, Sun, Sunset, Moon } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import HomeEffects from "@/components/HomeEffects";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { dfConfirm } from "@/lib/dialog";
import { SkeletonList } from "@/components/loaders";
import {
  PERIODS, GREETINGS, OWL_LINE, EFFECTS, SEASONS, periodOf, resolveLook, homeText, festivalName, festivalBadge,
  forcedKey, clearHomeLooksCache,
} from "@/lib/homeLook";

// Admin › Home looks: everything about the top of the customer Home screen, with a live preview.
//  • Preview any look at any time of day, then show it to customers (until a date, or until Auto again).
//  • Season looks: on/off and the line under the greeting.
//  • Festivals: name, badge, picture, dates; add your own, delete any.
//  • Greetings for each time of day ({name} = the customer's first name).
// The WhatsApp and Instagram welcome uses the same greetings, festival badge and night owl line.

const inp = "h-11 w-full rounded-[12px] border-[1.5px] border-slate-200 bg-white px-3 text-sm text-navy outline-none focus:border-2 focus:border-navy";
const card = "rounded-2xl border border-border bg-white p-4 shadow-card";
const h2 = "text-[15px] font-extrabold text-navy";
const fmt = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
const BLANK_SETTINGS = { id: "main", effects_on: true, weather_on: true, forced_look: null, forced_until: null, seasons: {}, greetings: {} };
const slug = (name) => `${(name || "festival").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "festival"}-${Math.random().toString(36).slice(2, 6)}`;

function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-navy" : "bg-slate-300"}`}>
      <span style={{ backgroundColor: "#ffffff" }} className={`absolute top-1 h-5 w-5 rounded-full shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

function Pick({ on, onClick, label, sub }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`flex min-h-[52px] flex-col items-start justify-center rounded-xl border-[1.5px] px-2.5 py-2 text-left ${on ? "border-navy bg-navy text-white" : "border-slate-200 bg-white text-navy"}`}>
      <span className="text-[13px] font-bold leading-tight">{label}</span>
      {sub && <span className={`mt-0.5 text-[11px] leading-tight ${on ? "text-white/80" : "text-slate-500"}`}>{sub}</span>}
    </button>
  );
}

/** The customer Home header as it would look. */
function Preview({ look, text }) {
  const period = text.period;
  const Icon = period === "evening" ? Sunset : period === "late" || period === "owl" ? Moon : Sun;
  return (
    <div className="relative mx-auto w-full max-w-[420px] overflow-hidden rounded-[26px] bg-navy px-4 pb-4 pt-4 text-white">
      {look.effect && <HomeEffects look={look.effect} />}
      <div className="relative">
        {text.badge && <span className="mb-1.5 inline-block rounded-full bg-[#FFC107] px-2.5 py-0.5 text-[11.5px] font-extrabold text-navy">{text.badge}</span>}
        <p className="font-heading text-2xl font-extrabold leading-tight">{text.greeting}<Icon className="ml-2 inline-block h-5 w-5 align-[-2px] text-[#FFC107]" aria-hidden="true" /></p>
        <p className="mt-0.5 text-[13px] text-white/75">{text.subline}</p>
        <div className="mt-3 flex items-center gap-2 rounded-[14px] bg-white px-3.5 py-3 text-[15px] text-slate-500 shadow-card"><Search className="h-5 w-5" /> Passport</div>
      </div>
    </div>
  );
}

export default function AdminHomeLooks() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [settings, setSettings] = useState(null);
  const [saved, setSaved] = useState(null);        // settings as stored, to know what is unsaved
  const [edits, setEdits] = useState({});          // festival id -> changed fields (new ones too)
  const [preview, setPreview] = useState("now");   // "now" = what customers see, else a look key
  const [time, setTime] = useState("now");
  const [until, setUntil] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({});
  const sample = (user?.full_name || "").trim().split(/\s+/)[0] || "Syed";

  const load = async () => {
    const [a, b] = await Promise.all([
      supabase.from("home_looks").select("*").order("sort", { ascending: true }),
      supabase.from("home_look_settings").select("*").eq("id", "main").maybeSingle(),
    ]);
    if (a.error) throw a.error;
    const s = { ...BLANK_SETTINGS, ...(b.data || {}) };
    setRows(a.data || []); setSettings(s); setSaved(s);
  };
  useEffect(() => { load().catch(() => { setRows([]); setSettings(BLANK_SETTINGS); setSaved(BLANK_SETTINGS); setMsg({ top: "Couldn't load Home looks. Refresh the page." }); }); }, []);

  // Festivals with unsaved changes applied, so the preview shows them straight away.
  const festivals = useMemo(() => {
    const list = (rows || []).map((r) => ({ ...r, ...edits[r.id] }));
    Object.entries(edits).filter(([, e]) => e._new).forEach(([id, e]) => list.push({ id, active: true, sort: 1000, ...e }));
    return list;
  }, [rows, edits]);

  if (!rows || !settings) return <AdminLayout title="Home looks"><SkeletonList count={4} /></AdminLayout>;

  const now = new Date();
  const live = resolveLook({ rows: festivals, settings: saved, now });
  const liveKey = live.key || "none";
  const lookFor = (key) => (key === "now" ? resolveLook({ rows: festivals, settings, now }) : resolveLook({ rows: festivals, settings: { ...settings, forced_look: key, forced_until: null }, now }));
  const shown = lookFor(preview);
  const period = time === "now" ? periodOf(now) : time;
  const text = { ...homeText({ period, first: sample, returning: true, look: shown, settings }), period };
  const forced = forcedKey(saved, now);
  const nameOf = (key) => {
    if (!key || key === "none") return "No effect";
    if (key === "off") return "No effect";
    if (key.startsWith("season:")) return SEASONS[key.slice(7)]?.label;
    const r = festivals.find((f) => `festival:${f.id}` === key);
    return r ? festivalName(r) : "A deleted festival";
  };

  // ---- saving ----
  const saveSettings = async (patch, key = "settings") => {
    const next = { ...settings, ...patch };
    setBusy(key); setMsg({});
    const row = { id: "main", effects_on: next.effects_on, weather_on: next.weather_on, forced_look: next.forced_look || null, forced_until: next.forced_until || null, seasons: next.seasons || {}, greetings: next.greetings || {} };
    const { error } = await supabase.from("home_look_settings").upsert(row);
    setBusy("");
    if (error) return setMsg({ [key]: "Couldn't save. Try again." });
    setSettings(next); setSaved(next); clearHomeLooksCache();
    setMsg({ [key]: "Saved. Customers see it the next time they open Home." });
  };
  const showToCustomers = () => {
    if (until && until < new Date().toISOString().slice(0, 10)) return setMsg({ show: "Pick today or a later day." });
    saveSettings({ forced_look: preview, forced_until: until || null }, "show");
  };

  const setF = (id, k, v) => setEdits((e) => ({ ...e, [id]: { ...e[id], [k]: v } }));
  const saveFestival = async (f) => {
    if (!f.name?.trim()) return setMsg({ [f.id]: "Give the festival a name." });
    if ((f.starts_on && !f.ends_on) || (!f.starts_on && f.ends_on)) return setMsg({ [f.id]: "Set both dates, or clear both." });
    if (f.starts_on && f.ends_on && f.ends_on < f.starts_on) return setMsg({ [f.id]: "The last day must be on or after the first day." });
    setBusy(f.id); setMsg({});
    const row = { id: f.id, name: f.name.trim().slice(0, 40), badge: (f.badge || "").trim().slice(0, 40), effect: f.effect || "none", starts_on: f.starts_on || null, ends_on: f.ends_on || null, active: f.active !== false, sort: f.sort ?? 1000 };
    const { error } = await supabase.from("home_looks").upsert(row);
    setBusy("");
    if (error) return setMsg({ [f.id]: "Couldn't save. Try again." });
    setEdits((e) => { const n = { ...e }; delete n[f.id]; return n; });
    clearHomeLooksCache();
    await load();
    setMsg({ [f.id]: "Saved." });
  };
  const deleteFestival = async (f) => {
    if (edits[f.id]?._new) { setEdits((e) => { const n = { ...e }; delete n[f.id]; return n; }); return; }
    if (!(await dfConfirm(`Delete ${festivalName(f)}? Its dates, badge and picture go too.`, { ok: "Delete", cancel: "Keep it", danger: true }))) return;
    setBusy(f.id);
    const { error } = await supabase.from("home_looks").delete().eq("id", f.id);
    if (!error && saved.forced_look === `festival:${f.id}`) await saveSettings({ forced_look: null, forced_until: null }, "show");
    setBusy("");
    if (error) return setMsg({ [f.id]: "Couldn't delete. Try again." });
    clearHomeLooksCache(); load();
  };
  const addFestival = () => {
    const id = slug("festival");
    setEdits((e) => ({ ...e, [id]: { _new: true, name: "", badge: "", effect: "newyear", starts_on: null, ends_on: null, active: true, sort: 1000 } }));
  };

  const seasonsDirty = JSON.stringify(settings.seasons || {}) !== JSON.stringify(saved.seasons || {});
  const greetDirty = JSON.stringify(settings.greetings || {}) !== JSON.stringify(saved.greetings || {});
  const setSeason = (k, field, v) => setSettings((s) => ({ ...s, seasons: { ...s.seasons, [k]: { ...(s.seasons?.[k] || {}), [field]: v } } }));
  const setGreet = (p, field, v) => setSettings((s) => ({ ...s, greetings: { ...s.greetings, [p]: p === "owl_line" ? v : { ...(s.greetings?.[p] || {}), [field]: v } } }));

  return (
    <AdminLayout title="Home looks">
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">The top of the customer Home screen: the picture behind the header, the festival badge and the greeting. The WhatsApp and Instagram welcome uses the same greeting and badge.</p>
      {msg.top && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{msg.top}</p>}

      <div className="space-y-4">
        {/* ---------- preview ---------- */}
        <section className={card} aria-label="Preview">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Customers see now</p>
          <p className="mt-0.5 text-[15px] font-extrabold text-navy">
            {nameOf(liveKey)}{saved.effects_on === false && liveKey !== "off" ? " (picture off)" : ""}
            <span className="ml-2 text-xs font-semibold text-muted-foreground">{forced ? (saved.forced_until ? `Picked by you until ${fmt(saved.forced_until)}` : "Picked by you") : "Auto, by date and season"}</span>
          </p>
          <div className="mt-3"><Preview look={shown} text={text} /></div>

          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Look</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Pick on={preview === "now"} onClick={() => setPreview("now")} label="Auto" sub="By date and season" />
            {Object.entries(SEASONS).map(([k, s]) => <Pick key={k} on={preview === `season:${k}`} onClick={() => setPreview(`season:${k}`)} label={s.label} sub={s.when} />)}
            <Pick on={preview === "off"} onClick={() => setPreview("off")} label="No effect" sub="Greeting only" />
            {festivals.filter((f) => !edits[f.id]?._new).map((f) => <Pick key={f.id} on={preview === `festival:${f.id}`} onClick={() => setPreview(`festival:${f.id}`)} label={festivalName(f)} sub={f.starts_on ? `${fmt(f.starts_on)} to ${fmt(f.ends_on)}` : "No dates yet"} />)}
          </div>

          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Time of day (India time)</p>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            <Pick on={time === "now"} onClick={() => setTime("now")} label="Now" sub={PERIODS[periodOf(now)].label} />
            {Object.entries(PERIODS).map(([k, p]) => <Pick key={k} on={time === k} onClick={() => setTime(k)} label={p.label} sub={p.when} />)}
          </div>

          <div className="mt-4 rounded-xl bg-[#F4F6FB] p-3">
            {preview === "now" ? (
              forced ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 text-sm text-navy">Customers see {nameOf(forced)} because you picked it.</span>
                  <button type="button" disabled={busy === "show"} onClick={() => saveSettings({ forced_look: null, forced_until: null }, "show")} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-50">Go back to Auto</button>
                </div>
              ) : <p className="text-sm text-navy">Auto picks a festival when its dates include today, otherwise the season look.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-navy">Show <b>{nameOf(preview)}</b> to every customer now, in place of Auto.</p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="block min-w-[160px] flex-1"><span className="mb-1 block text-xs font-bold text-navy">Until (last day, optional)</span>
                    <input type="date" className={inp} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
                  <button type="button" disabled={busy === "show" || (saved.forced_look === preview && (saved.forced_until || "") === until)} onClick={showToCustomers} className="h-11 rounded-xl bg-gold px-4 text-sm font-extrabold text-navy disabled:opacity-50">Show to customers</button>
                </div>
                <p className="text-[11px] text-muted-foreground">Leave Until empty to keep it until you go back to Auto.</p>
              </div>
            )}
            {msg.show && <p className={`mt-2 text-xs font-medium ${msg.show.startsWith("Saved") ? "text-emerald-700" : "text-red-600"}`}>{msg.show}</p>}
          </div>
        </section>

        {/* ---------- switches ---------- */}
        <section className={card} aria-label="Switches">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="flex-1"><span className="block text-sm font-semibold text-navy">Pictures on Home</span><span className="block text-xs text-muted-foreground">Off keeps the greeting and badge, without the moving picture</span></span>
              <Switch on={settings.effects_on !== false} label="Pictures on Home" onChange={(v) => saveSettings({ effects_on: v }, "settings")} />
            </div>
            <div className="flex items-center gap-3">
              <span className="flex-1"><span className="block text-sm font-semibold text-navy">Season looks on normal days</span><span className="block text-xs text-muted-foreground">Rain, heat, mist and night when no festival is on</span></span>
              <Switch on={settings.weather_on !== false} label="Season looks on normal days" onChange={(v) => saveSettings({ weather_on: v }, "settings")} />
            </div>
          </div>
          {msg.settings && <p className={`mt-2 text-xs font-medium ${msg.settings.startsWith("Saved") ? "text-emerald-700" : "text-red-600"}`}>{msg.settings}</p>}
        </section>

        {/* ---------- season looks ---------- */}
        <section className={card} aria-label="Season looks">
          <h2 className={h2}>Season looks</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">They follow the month and the time in India. The line shows under the greeting; leave it empty for the usual line.</p>
          <div className="mt-3 space-y-3">
            {Object.entries(SEASONS).map(([k, s]) => (
              <div key={k} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-3">
                  <span className="flex-1"><span className="block text-sm font-bold text-navy">{s.label}</span><span className="block text-xs text-muted-foreground">{s.when}</span></span>
                  <button type="button" onClick={() => setPreview(`season:${k}`)} className="h-9 rounded-lg bg-[#F1F3F8] px-3 text-xs font-semibold text-navy">Preview</button>
                  <Switch on={settings.seasons?.[k]?.on !== false} label={`${s.label} on`} onChange={(v) => setSeason(k, "on", v)} />
                </div>
                <input className={`${inp} mt-2`} maxLength={90} placeholder={s.line || "Passport, PAN, certificates, printing and more"} value={settings.seasons?.[k]?.line ?? s.line} onChange={(e) => setSeason(k, "line", e.target.value)} aria-label={`${s.label} line`} />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" disabled={!seasonsDirty || busy === "seasons"} onClick={() => saveSettings({}, "seasons")} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-40">{busy === "seasons" ? "Saving…" : "Save season looks"}</button>
            {msg.seasons && <span className={`text-xs font-medium ${msg.seasons.startsWith("Saved") ? "text-emerald-700" : "text-red-600"}`}>{msg.seasons}</span>}
          </div>
        </section>

        {/* ---------- festivals ---------- */}
        <section aria-label="Festivals" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className={h2}>Festivals</h2>
            <button type="button" onClick={addFestival} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-navy px-3.5 text-sm font-bold text-white"><Plus className="h-4 w-4" />Add a festival</button>
          </div>
          <p className="-mt-1 px-1 text-xs text-muted-foreground">A festival shows between its two dates, India time, in place of the season look.</p>
          {festivals.map((f) => {
            const dirty = !!edits[f.id];
            const isNew = !!edits[f.id]?._new;
            return (
              <div key={f.id} className={card}>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-[15px] font-extrabold text-navy">{isNew ? "New festival" : festivalName(f)}</span>
                  {!isNew && <button type="button" onClick={() => setPreview(`festival:${f.id}`)} className="h-9 rounded-lg bg-[#F1F3F8] px-3 text-xs font-semibold text-navy">Preview</button>}
                  <button type="button" aria-label={`Delete ${festivalName(f)}`} disabled={busy === f.id} onClick={() => deleteFestival(f)} className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-700"><Trash2 className="h-4 w-4" /></button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Name</span>
                    <input className={inp} maxLength={40} value={f.name ?? festivalName(f)} placeholder="e.g. Ugadi" onChange={(e) => setF(f.id, "name", e.target.value)} /></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Badge above the greeting</span>
                    <input className={inp} maxLength={40} value={f.badge ?? festivalBadge(f)} placeholder="e.g. Happy Ugadi" onChange={(e) => setF(f.id, "badge", e.target.value)} /></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Picture</span>
                    <select className={inp} value={f.effect || "none"} onChange={(e) => setF(f.id, "effect", e.target.value)}>
                      {Object.entries(EFFECTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      <option value="none">No picture</option>
                    </select></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">First day</span>
                    <input type="date" className={inp} value={f.starts_on || ""} onChange={(e) => setF(f.id, "starts_on", e.target.value || null)} /></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Last day</span>
                    <input type="date" className={inp} value={f.ends_on || ""} onChange={(e) => setF(f.id, "ends_on", e.target.value || null)} /></label>
                  <label className="flex items-end gap-2 pb-2.5 text-sm font-semibold text-navy">
                    <input type="checkbox" checked={f.active !== false} onChange={(e) => setF(f.id, "active", e.target.checked)} className="h-5 w-5 accent-[#0A1D4D]" /> Show on its dates
                  </label>
                </div>
                {f.effect && f.effect !== "none" && <div className="relative mt-3 h-[72px] overflow-hidden rounded-[14px] bg-navy"><HomeEffects look={f.effect} /></div>}
                {f.id === "newyear" && <p className="mt-2 text-[11px] text-muted-foreground">The year is added to the badge by itself unless you type one.</p>}
                <div className="mt-3 flex items-center gap-3">
                  <button type="button" disabled={!dirty || busy === f.id} onClick={() => saveFestival(f)} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-40">{busy === f.id ? "Saving…" : isNew ? "Add festival" : "Save"}</button>
                  {msg[f.id] && <span className={`text-xs font-medium ${msg[f.id] === "Saved." ? "text-emerald-700" : "text-red-600"}`}>{msg[f.id]}</span>}
                </div>
              </div>
            );
          })}
        </section>

        {/* ---------- greetings ---------- */}
        <section className={card} aria-label="Greetings">
          <h2 className={h2}>Greetings</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{"{name}"} becomes the customer's first name. Leave a box empty for the usual wording.</p>
          <div className="mt-3 space-y-3">
            {Object.entries(PERIODS).map(([p, info]) => (
              <div key={p} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <span className="flex-1"><span className="block text-sm font-bold text-navy">{info.label}</span><span className="block text-xs text-muted-foreground">{info.when}</span></span>
                  <button type="button" onClick={() => setTime(p)} className="h-9 rounded-lg bg-[#F1F3F8] px-3 text-xs font-semibold text-navy">Preview</button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Signed in</span>
                    <input className={inp} maxLength={60} placeholder={GREETINGS[p].named} value={settings.greetings?.[p]?.named || ""} onChange={(e) => setGreet(p, "named", e.target.value)} /></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Not signed in</span>
                    <input className={inp} maxLength={60} placeholder={GREETINGS[p].plain} value={settings.greetings?.[p]?.plain || ""} onChange={(e) => setGreet(p, "plain", e.target.value)} /></label>
                </div>
              </div>
            ))}
            <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Night owl line (12 to 5 AM, under the greeting and in the WhatsApp welcome)</span>
              <input className={inp} maxLength={90} placeholder={OWL_LINE} value={settings.greetings?.owl_line || ""} onChange={(e) => setGreet("owl_line", null, e.target.value)} /></label>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" disabled={!greetDirty || busy === "greetings"} onClick={() => saveSettings({}, "greetings")} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-40">{busy === "greetings" ? "Saving…" : "Save greetings"}</button>
            {msg.greetings && <span className={`text-xs font-medium ${msg.greetings.startsWith("Saved") ? "text-emerald-700" : "text-red-600"}`}>{msg.greetings}</span>}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
