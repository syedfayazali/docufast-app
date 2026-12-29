import React, { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import HomeEffects from "@/components/HomeEffects";
import { supabase } from "@/lib/supabase";
import { SkeletonList } from "@/components/loaders";
import { FESTIVALS, SEASONS, festivalToday, seasonLook, clearHomeLooksCache } from "@/lib/homeLook";

// Home looks: the festival dates and the on/off switches for the effect behind the customer Home header.
// A festival shows between its two dates (India time); when none is on, the season look shows.
const ORDER = ["snow", "newyear", "sankranti", "eid", "bathukamma", "diwali"];
const inp = "h-11 w-full rounded-[12px] border-[1.5px] border-slate-200 bg-white px-3 text-sm text-navy outline-none focus:border-2 focus:border-navy";
const fmt = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

function Strip({ look }) {
  return (
    <div className="relative h-[92px] overflow-hidden rounded-[16px] bg-navy">
      <HomeEffects look={look} />
    </div>
  );
}

function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-navy" : "bg-slate-300"}`}>
      <span style={{ backgroundColor: "#ffffff" }} className={`absolute top-1 h-5 w-5 rounded-full shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

export default function AdminHomeLooks() {
  const [rows, setRows] = useState(null);
  const [settings, setSettings] = useState(null);
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState("");
  const [msg, setMsg] = useState({});

  const load = async () => {
    const [a, b] = await Promise.all([
      supabase.from("home_looks").select("*"),
      supabase.from("home_look_settings").select("*").eq("id", "main").maybeSingle(),
    ]);
    setRows(a.data || []);
    setSettings(b.data || { id: "main", effects_on: true, weather_on: true });
  };
  useEffect(() => { load().catch(() => { setRows([]); setSettings({ id: "main", effects_on: true, weather_on: true }); }); }, []);

  const saveSettings = async (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    const { error } = await supabase.from("home_look_settings").upsert({ id: "main", effects_on: next.effects_on, weather_on: next.weather_on });
    if (error) { setMsg({ settings: "Couldn't save. Try again." }); load(); } else { setMsg({}); clearHomeLooksCache(); }
  };

  const rowOf = (id) => ({ id, active: true, starts_on: null, ends_on: null, ...(rows || []).find((r) => r.id === id), ...edits[id] });
  const setEdit = (id, k, v) => setEdits((e) => ({ ...e, [id]: { ...e[id], [k]: v } }));
  const saveRow = async (id) => {
    const r = rowOf(id);
    if ((r.starts_on && !r.ends_on) || (!r.starts_on && r.ends_on)) return setMsg({ [id]: "Set both dates, or clear both." });
    if (r.starts_on && r.ends_on && r.ends_on < r.starts_on) return setMsg({ [id]: "The last day must be on or after the first day." });
    setSaving(id); setMsg({});
    const { error } = await supabase.from("home_looks").upsert({ id, active: r.active !== false, starts_on: r.starts_on || null, ends_on: r.ends_on || null });
    setSaving("");
    if (error) return setMsg({ [id]: "Couldn't save. Try again." });
    setEdits((e) => { const n = { ...e }; delete n[id]; return n; });
    clearHomeLooksCache();
    setMsg({ [id]: "Saved." });
    load();
  };

  const today = rows ? festivalToday(rows) : null;
  const season = seasonLook();
  const showing = settings?.effects_on === false ? null : today || (settings?.weather_on === false ? null : season);
  const showingName = showing ? (FESTIVALS[showing] || SEASONS[showing]).label : "No effect";

  return (
    <AdminLayout title="Home looks">
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">
        The effect behind the customer Home header. A festival shows between its dates, India time. On other days the season look shows: rain Jun to Sep, stars at night, mist on winter mornings, heat on summer afternoons. Customers can also turn it off in Profile.
      </p>

      {!rows || !settings ? <SkeletonList count={3} /> : (
        <div className="space-y-3">
          <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Customers see now</p>
            <p className="mt-1 text-[15px] font-extrabold text-navy">{showingName}</p>
            {showing && <div className="mt-3"><Strip look={showing} /></div>}
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex-1 text-sm font-semibold text-navy">Show effects on Home</span>
                <Switch on={settings.effects_on !== false} label="Show effects on Home" onChange={(v) => saveSettings({ effects_on: v })} />
              </div>
              <div className="flex items-center gap-3">
                <span className="flex-1 text-sm font-semibold text-navy">Season looks when no festival is on</span>
                <Switch on={settings.weather_on !== false} label="Season looks when no festival is on" onChange={(v) => saveSettings({ weather_on: v })} />
              </div>
            </div>
            {msg.settings && <p className="mt-2 text-xs font-medium text-red-600">{msg.settings}</p>}
          </div>

          <h2 className="px-1 pt-2 text-[15px] font-extrabold text-navy">Festival dates</h2>
          {ORDER.map((id) => {
            const r = rowOf(id);
            const dirty = !!edits[id];
            const live = today === id;
            return (
              <div key={id} className="rounded-2xl border border-border bg-white p-3 shadow-card">
                <Strip look={id} />
                <div className="mt-3 flex items-center gap-2">
                  <span className="flex-1 text-[15px] font-extrabold text-navy">{FESTIVALS[id].label}</span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${live ? "bg-emerald-50 text-emerald-700" : r.active === false ? "bg-slate-100 text-slate-600" : r.starts_on ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-800"}`}>
                    {live ? "Showing now" : r.active === false ? "Off" : r.starts_on ? `${fmt(r.starts_on)} to ${fmt(r.ends_on)}` : "No dates yet"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Greeting badge: {FESTIVALS[id].badge}{id === "newyear" ? " and the year" : ""}</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">First day</span>
                    <input type="date" className={inp} value={r.starts_on || ""} onChange={(e) => setEdit(id, "starts_on", e.target.value || null)} /></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold text-navy">Last day</span>
                    <input type="date" className={inp} value={r.ends_on || ""} onChange={(e) => setEdit(id, "ends_on", e.target.value || null)} /></label>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <label className="flex flex-1 items-center gap-2 text-sm font-semibold text-navy">
                    <input type="checkbox" checked={r.active !== false} onChange={(e) => setEdit(id, "active", e.target.checked)} className="h-5 w-5 accent-[#0A1D4D]" /> Show this festival
                  </label>
                  <button type="button" disabled={!dirty || saving === id} onClick={() => saveRow(id)} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-40">{saving === id ? "Saving…" : "Save"}</button>
                </div>
                {msg[id] && <p className={`mt-2 text-xs font-medium ${msg[id] === "Saved." ? "text-emerald-700" : "text-red-600"}`}>{msg[id]}</p>}
              </div>
            );
          })}
        </div>
      )}
    </AdminLayout>
  );
}
