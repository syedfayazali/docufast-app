import React, { useEffect, useMemo, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Tabs, Empty } from "@/components/admin/ui";
import { ShieldCheck, Users, KeyRound, CheckCircle2, UserPlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { useStaffAccess, forgetStaffAccess } from "@/lib/staffAccess";
import { dfConfirm, dfAlert } from "@/lib/dialog";

// Team and security: who can sign in to the admin, what each role may do, actions waiting for the
// Owner's approval, and your own two-step sign-in. Data lives in staff, staff_roles and staff_approvals
// (migration 033); the database enforces every rule shown here.
const SECTIONS = [
  ["today", "Today"], ["support", "Support and WhatsApp"], ["orders", "Orders"], ["customers", "Customers"],
  ["crm", "CRM and bills"], ["network", "Print network"], ["money", "Money"], ["marketing", "Marketing"],
  ["hr", "HR and payroll"], ["team", "Team"], ["setup", "Setup"],
];
const LEVELS = [["none", "Hidden"], ["see", "See"], ["act", "Act"], ["manage", "Manage"]];
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

export default function AdminTeam() {
  const { isOwner } = useStaffAccess();
  const [tab, setTab] = useState("team");
  const [roles, setRoles] = useState([]);
  const [staff, setStaff] = useState([]);
  const [people, setPeople] = useState({});
  const [approvals, setApprovals] = useState([]);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);

  async function load() {
    const [r, s, a] = await Promise.all([
      supabase.from("staff_roles").select("*").order("builtin", { ascending: false }).order("name"),
      supabase.from("staff").select("*").order("created_date"),
      supabase.from("staff_approvals").select("*").order("created_date", { ascending: false }).limit(50),
    ]);
    if (r.error && /staff_roles/.test(r.error.message || "")) { setMissing(true); setReady(true); return; }
    setRoles(r.data || []); setStaff(s.data || []); setApprovals(a.data || []);
    const ids = [...new Set([...(s.data || []).map((x) => x.user_id), ...(a.data || []).map((x) => x.asked_by)].filter(Boolean))];
    if (ids.length) {
      const { data } = await supabase.from("profiles").select("id, email, full_name").in("id", ids);
      setPeople(Object.fromEntries((data || []).map((p) => [p.id, p])));
    }
    setReady(true);
  }
  useEffect(() => { load(); }, []);

  const pending = approvals.filter((a) => a.status === "pending");
  return (
    <AdminLayout title="Team and security" subtitle="Who can sign in, what each role can do, and actions waiting for your approval.">
      {missing ? (
        <Card><Empty icon={ShieldCheck} title="Team tables are not set up yet" text="Run migration 033 in Supabase first. Until then only admins can open the admin." /></Card>
      ) : (
        <div className="space-y-4">
          {isOwner && pending.length > 0 && <Approvals items={pending} people={people} onDone={load} />}
          <Tabs value={tab} onChange={setTab} items={[["team", "Team", staff.length], ["roles", "Roles"], ["security", "Your sign-in"], ["history", "Decided", approvals.length - pending.length]]} />
          {!ready ? <Card><p className="text-sm text-muted-foreground">Loading…</p></Card>
            : tab === "team" ? <Team staff={staff} roles={roles} people={people} isOwner={isOwner} onChange={load} />
            : tab === "roles" ? <Roles roles={roles} isOwner={isOwner} onChange={load} />
            : tab === "security" ? <TwoStep />
            : <History items={approvals.filter((a) => a.status !== "pending")} people={people} />}
        </div>
      )}
    </AdminLayout>
  );
}

function Approvals({ items, people, onDone }) {
  const decide = async (a, status) => {
    const { error } = await supabase.from("staff_approvals").update({ status, decided_at: new Date().toISOString() }).eq("id", a.id);
    if (error) return dfAlert(error.message);
    onDone();
  };
  return (
    <Card title={`Waiting for your approval (${items.length})`} className="border-[#F3D58A] bg-[#FFF8E6]">
      <div className="space-y-2">
        {items.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-navy">{a.summary}</p>
              <p className="text-xs text-muted-foreground">Asked by {people[a.asked_by]?.full_name || people[a.asked_by]?.email || "a team member"} · {fmt(a.created_date)}</p>
            </div>
            <button type="button" onClick={() => decide(a, "approved")} className="h-10 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white">Approve</button>
            <button type="button" onClick={() => decide(a, "declined")} className="h-10 rounded-lg border border-border bg-white px-4 text-sm font-bold text-navy">Decline</button>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Team({ staff, roles, people, isOwner, onChange }) {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("support");
  const [busy, setBusy] = useState(false);
  const roleName = (id) => roles.find((r) => r.id === id)?.name || id;

  const invite = async (e) => {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!em) return;
    setBusy(true);
    try {
      const { data: p } = await supabase.from("profiles").select("id, email, full_name, role").ilike("email", em).maybeSingle();
      if (!p) return dfAlert("No DocuFast account uses that email yet. Ask them to sign up in the DocuFast app first (with this email), then add them here.");
      if (p.role === "admin") return dfAlert("That person is already an Owner.");
      const { error } = await supabase.from("staff").upsert({ user_id: p.id, role_id: role, active: true, invited_by: user?.id }, { onConflict: "user_id" });
      if (error) return dfAlert(error.message);
      setEmail(""); onChange();
    } finally { setBusy(false); }
  };
  const update = async (s, patch) => {
    const { error } = await supabase.from("staff").update(patch).eq("user_id", s.user_id);
    if (error) return dfAlert(error.message);
    forgetStaffAccess(); onChange();
  };
  const remove = async (s) => {
    if (!(await dfConfirm(`Remove ${people[s.user_id]?.full_name || people[s.user_id]?.email || "this person"} from the team? They lose admin access straight away. Their past work stays in the records.`))) return;
    const { error } = await supabase.from("staff").delete().eq("user_id", s.user_id);
    if (error) return dfAlert(error.message);
    onChange();
  };

  return (
    <div className="space-y-4">
      {isOwner && (
        <Card title="Add a team member" subtitle="They sign in with their own DocuFast account. Choose what their role can do.">
          <form onSubmit={invite} className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-bold text-navy">Their email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" className="h-11 rounded-xl border border-border px-3 text-base font-medium" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-navy">Role
              <select value={role} onChange={(e) => setRole(e.target.value)} className="h-11 rounded-xl border border-border bg-white px-3 text-sm font-semibold">
                {roles.filter((r) => r.id !== "owner").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <button disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-60"><UserPlus className="h-4 w-4" /> Add</button>
          </form>
        </Card>
      )}
      <Card title="Team" flush>
        {staff.length === 0 ? (
          <Empty icon={Users} title="No team members yet" text="Owners (admins) always have full access. Add staff above when you hire." />
        ) : (
          <ul className="divide-y divide-border">
            {staff.map((s) => {
              const p = people[s.user_id] || {};
              return (
                <li key={s.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/5 text-xs font-extrabold text-navy">{(p.full_name || p.email || "?").slice(0, 2).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-navy">{p.full_name || p.email || "Team member"}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.email} · added {fmt(s.created_date)}</p>
                  </div>
                  {isOwner ? (
                    <select aria-label="Role" value={s.role_id} onChange={(e) => update(s, { role_id: e.target.value })} className="h-9 rounded-lg border border-border bg-white px-2 text-sm font-semibold">
                      {roles.filter((r) => r.id !== "owner").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  ) : <Badge tone="navy">{roleName(s.role_id)}</Badge>}
                  {s.active ? <Badge tone="green">Active</Badge> : <Badge tone="slate">Switched off</Badge>}
                  {isOwner && (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => update(s, { active: !s.active })} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-navy">{s.active ? "Switch off" : "Switch on"}</button>
                      <button type="button" onClick={() => remove(s)} className="h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700">Remove</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Roles({ roles, isOwner, onChange }) {
  const [sel, setSel] = useState(roles.find((r) => r.id !== "owner")?.id || "owner");
  const role = roles.find((r) => r.id === sel);
  const [draft, setDraft] = useState(role?.perms || {});
  useEffect(() => { setDraft(role?.perms || {}); }, [sel, role?.perms]);
  const changed = useMemo(() => JSON.stringify(draft) !== JSON.stringify(role?.perms || {}), [draft, role]);
  if (!role) return null;
  const locked = role.id === "owner" || !isOwner;
  const lvl = (k) => draft[k] ?? draft["*"] ?? "none";
  const save = async () => {
    const { error } = await supabase.from("staff_roles").update({ perms: draft }).eq("id", role.id);
    if (error) return dfAlert(error.message);
    forgetStaffAccess(); onChange();
  };
  return (
    <Card title="Roles: what each one can do" subtitle="See = look only. Act = change orders, chats, bills. Manage = also delete and change settings.">
      <div className="mb-4 flex flex-wrap gap-2">
        {roles.map((r) => (
          <button key={r.id} type="button" onClick={() => setSel(r.id)} className={`h-9 rounded-lg px-3 text-sm font-bold ${r.id === sel ? "bg-navy text-white" : "border border-border bg-white text-navy"}`}>{r.name}</button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground"><th className="py-2 pr-3">Section</th>{LEVELS.map(([k, l]) => <th key={k} className="px-2 py-2 text-center">{l}</th>)}</tr></thead>
          <tbody>
            {SECTIONS.map(([k, label]) => (
              <tr key={k} className="border-t border-border">
                <td className="py-2.5 pr-3 font-semibold text-navy">{label}</td>
                {LEVELS.map(([v]) => (
                  <td key={v} className="px-2 text-center">
                    <input type="radio" name={`perm-${k}`} aria-label={`${label}: ${v}`} checked={lvl(k) === v} disabled={locked}
                      onChange={() => setDraft((d) => ({ ...d, [k]: v }))} className="h-4 w-4 accent-[#0A1D4D]" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{role.id === "owner" ? "The Owner can always do everything." : !isOwner ? "Only the Owner can change roles." : "Refunds over the limit, payouts, price changes, exports and new team members always need the Owner's approval."}</p>
        {!locked && <button type="button" disabled={!changed} onClick={save} className="h-10 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-40">Save {role.name}</button>}
      </div>
    </Card>
  );
}

function TwoStep() {
  const [factors, setFactors] = useState(null);
  const [enroll, setEnroll] = useState(null);   // { id, qr, secret }
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");

  const refresh = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) { setMsg(error.message); setFactors([]); return; }
    setFactors((data?.totp || []).filter((f) => f.status === "verified"));
  };
  useEffect(() => { refresh(); }, []);

  const start = async () => {
    setMsg("");
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "DocuFast admin" });
    if (error) return setMsg(error.message);
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  };
  const verify = async (e) => {
    e.preventDefault();
    const { data: ch, error: e1 } = await supabase.auth.mfa.challenge({ factorId: enroll.id });
    if (e1) return setMsg(e1.message);
    const { error: e2 } = await supabase.auth.mfa.verify({ factorId: enroll.id, challengeId: ch.id, code: code.replace(/\s/g, "") });
    if (e2) return setMsg("That code didn't work. Check the time on your phone and try the newest code.");
    setEnroll(null); setCode(""); refresh();
  };
  const remove = async (f) => {
    if (!(await dfConfirm("Turn off two-step sign-in? Anyone with your email could then sign in with just an email code."))) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) return setMsg(error.message);
    refresh();
  };

  return (
    <Card title="Your two-step sign-in" subtitle="After the email code, the admin also asks for a 6-digit code from Google Authenticator or a similar app.">
      {factors === null ? <p className="text-sm text-muted-foreground">Checking…</p>
        : factors.length ? (
          <div className="flex flex-wrap items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-700" />
            <p className="flex-1 text-sm font-semibold text-navy">Two-step sign-in is on for your account.</p>
            <button type="button" onClick={() => remove(factors[0])} className="h-10 rounded-lg border border-red-200 px-3 text-sm font-bold text-red-700">Turn off</button>
          </div>
        ) : enroll ? (
          <form onSubmit={verify} className="flex flex-wrap items-start gap-5">
            <img src={enroll.qr} alt="QR code to scan with your authenticator app" className="h-44 w-44 rounded-xl border border-border bg-white p-2" />
            <div className="flex min-w-[220px] flex-1 flex-col gap-3">
              <p className="text-sm text-navy">1. Open Google Authenticator and scan this code. Can't scan? Type this key: <span className="break-all font-mono text-xs font-bold">{enroll.secret}</span></p>
              <label className="flex flex-col gap-1 text-xs font-bold text-navy">2. Type the 6-digit code it shows
                <input inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} className="h-12 w-44 rounded-xl border-2 border-navy px-3 text-xl font-extrabold tracking-[0.3em]" />
              </label>
              <button className="h-11 w-44 rounded-xl bg-navy text-sm font-bold text-white">Turn on</button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <KeyRound className="h-6 w-6 text-[#9A5B00]" />
            <p className="flex-1 text-sm text-navy">Two-step sign-in is off. Turn it on so nobody can open the admin with just your email.</p>
            <button type="button" onClick={start} className="h-10 rounded-lg bg-navy px-4 text-sm font-bold text-white">Set it up</button>
          </div>
        )}
      {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
    </Card>
  );
}

function History({ items, people }) {
  if (!items.length) return <Card><Empty icon={CheckCircle2} title="Nothing decided yet" text="Approved and declined requests show here." /></Card>;
  return (
    <Card flush>
      <ul className="divide-y divide-border">
        {items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1"><p className="text-sm font-bold text-navy">{a.summary}</p><p className="text-xs text-muted-foreground">Asked by {people[a.asked_by]?.full_name || people[a.asked_by]?.email || "a team member"} · {fmt(a.created_date)}</p></div>
            <Badge tone={a.status === "approved" ? "green" : "red"}>{a.status === "approved" ? "Approved" : "Declined"}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
