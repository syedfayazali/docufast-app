import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { ButtonLoader } from "@/components/loaders";
import { useAuth } from "@/lib/AuthContext";
import { EDUCATION, ROLES, KINDS, getPrefs, savePrefs } from "@/lib/opportunities";

function Chips({ label, options, value, onChange, multi, labels }) {
  const on = (o) => (multi ? value.includes(o) : value === o);
  const tap = (o) => onChange(multi ? (value.includes(o) ? value.filter((x) => x !== o) : [...value, o]) : value === o ? "" : o);
  return (
    <fieldset className="mt-4">
      <legend className="mb-2 text-[12px] font-bold text-navy">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={on(o)} onClick={() => tap(o)}
            className={`h-10 rounded-xl border px-3.5 text-[13.5px] font-bold ${on(o) ? "border-navy bg-navy text-white" : "border-input bg-white text-navy"}`}>{labels ? labels[o] : o}</button>
        ))}
      </div>
    </fieldset>
  );
}

export default function UpdatesForYou() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [p, setP] = useState({ dob: "", education: "", roles: [], interests: [], district: "Mahabubnagar" });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { getPrefs(user?.id).then((r) => r && setP({ dob: r.dob || "", education: r.education || "", roles: r.roles || [], interests: r.interests || [], district: r.district || "" })).catch(() => {}); }, [user]);
  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setSaving(true); setErr("");
    try { await savePrefs(user.id, p); navigate("/updates?f=for-you", { replace: true }); }
    catch { setErr("Could not save. Check your internet and try again."); }
    finally { setSaving(false); }
  };
  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title="Show me what fits" subtitle="Asked once. Change it any time" />
      <main className="mx-auto max-w-xl px-4 pb-44 pt-4">
        <section className="rounded-2xl border border-border bg-white px-4 pb-4 pt-1 shadow-card">
          <label className="mt-3 block text-[12px] font-bold text-navy" htmlFor="dob">Date of birth</label>
          <input id="dob" type="date" value={p.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("dob")(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-input bg-white px-3.5 text-[15px] outline-none focus:border-gold" />
          <Chips label="Highest education" options={EDUCATION} value={p.education} onChange={set("education")} />
          <Chips label="I am a" options={ROLES} value={p.roles} onChange={set("roles")} multi />
          <Chips label="Show me" options={Object.keys(KINDS)} labels={Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.plural]))} value={p.interests} onChange={set("interests")} multi />
          <label className="mt-4 block text-[12px] font-bold text-navy" htmlFor="district">District</label>
          <input id="district" value={p.district} maxLength={40} onChange={(e) => set("district")(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-input bg-white px-3.5 text-[15px] outline-none focus:border-gold" />
        </section>
        <p className="mt-3 px-1 text-[11.5px] leading-relaxed text-muted-foreground">Used only to pick updates for you and to tell you when a new one fits. We do not share it. Leave anything blank to see more updates.</p>
        {err && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{err}</p>}
      </main>
      <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 px-4">
        <button onClick={save} disabled={saving} className="mx-auto flex h-[52px] w-full max-w-xl items-center justify-center rounded-[14px] bg-navy text-[15px] font-bold text-white shadow-navy">
          {saving ? <ButtonLoader>Saving…</ButtonLoader> : "Save and show my updates"}
        </button>
      </div>
      <BottomNav />
    </div>
  );
}
