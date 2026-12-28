import React, { useEffect, useMemo, useState } from "react";
import { Bell, Send, Users, User, FlaskConical, Search } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Empty } from "@/components/admin/ui";
import { DocSpinner } from "@/components/loaders";
import { backend } from "@/api/backend";
import { supabase } from "@/lib/supabase";
import { dfConfirm } from "@/lib/dialog";
import { cn } from "@/lib/utils";

// Where tapping the notification opens the app.
const PAGES = [
  ["/home", "Home"], ["/services", "All services"], ["/print", "Print near you"], ["/book-appointment", "Book an appointment"],
  ["/orders", "My orders"], ["/documents", "My Documents"], ["/send", "Send a parcel"],
];
const IDEAS = [
  ["Passport", "Need a passport? 🛂", "Fresh, renewal or Tatkal. We fill the form and book your slot. Tap to start."],
  ["Offer", "This week at DocuFast", "Get your PAN, certificates and PVC cards done from home. Tap to see services."],
  ["Holiday", "Office closed tomorrow", "DocuFast office is closed tomorrow. Orders on the app and WhatsApp still go through."],
];
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function AdminNotifications() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/home");
  const [audience, setAudience] = useState("all");
  const [users, setUsers] = useState([]);
  const [who, setWho] = useState(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [history, setHistory] = useState(null);

  const loadHistory = () => backend.entities.PushCampaign.list("-created_at", 30).then(setHistory).catch(() => setHistory([]));
  useEffect(() => {
    loadHistory();
    backend.entities.User.list("full_name", 1000).then((u) => setUsers(u.filter((x) => x.role !== "admin"))).catch(() => {});
  }, []);
  const matches = useMemo(() => (q.length < 2 ? [] : users.filter((u) => [u.full_name, u.email, u.phone].filter(Boolean).join(" ").toLowerCase().includes(q.toLowerCase())).slice(0, 6)), [q, users]);

  const ready = title.trim().length >= 2 && body.trim().length >= 2 && (audience !== "user" || who);
  const send = async (aud) => {
    setMsg(null);
    if (aud === "all" && !(await dfConfirm(`Send "${title.trim()}" to all ${users.length} customers now?\nIt can't be taken back.`, { ok: "Send to everyone" }))) return;
    setBusy(aud);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/push-send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` },
        body: JSON.stringify({ type: "broadcast", title, body, url, audience: aud, userId: who?.id }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Could not send.");
      setMsg({ ok: true, text: aud === "test"
        ? (j.reached ? "Sent to your phone. Check how it looks." : "Your phone has no notifications turned on. Open the DocuFast app and allow notifications first.")
        : `Delivered to ${j.reached} of ${j.users} ${j.users === 1 ? "customer" : "customers"} (${j.sentApp} in the app, ${j.sentWeb} in the browser). The rest haven't turned notifications on.` });
      if (aud !== "test") { setTitle(""); setBody(""); }
      loadHistory();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy("");
    }
  };

  return (
    <AdminLayout wide title="Notifications" subtitle="Send a message to customers' phones. It appears like a WhatsApp alert and opens the app.">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="min-w-0 space-y-4 lg:col-span-3">
          <Card title="New message">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <span className="self-center text-[11px] font-semibold text-muted-foreground">Start from:</span>
                {IDEAS.map(([k, t, b]) => (
                  <button key={k} type="button" onClick={() => { setTitle(t); setBody(b); }} className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-navy hover:bg-secondary">{k}</button>
                ))}
              </div>
              <Field label="Title" hint={`${title.length}/60`}>
                <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="e.g. Passport slots open this week" className={inputCls} />
              </Field>
              <Field label="Message" hint={`${body.length}/180`}>
                <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 180))} rows={3} placeholder="Short and clear. Say what to do: Tap to book." className={inputCls} />
              </Field>
              <Field label="When they tap it, open">
                <select value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls}>
                  {PAGES.map(([u, l]) => <option key={u} value={u}>{l}</option>)}
                </select>
              </Field>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-foreground">Send to</p>
                <div className="grid grid-cols-2 gap-2">
                  {[["all", Users, "All customers", `${users.length} people`], ["user", User, "One customer", "Search by name"]].map(([k, Icon, l, n]) => (
                    <button key={k} type="button" onClick={() => setAudience(k)} className={cn("flex items-center gap-2.5 rounded-xl border p-3 text-left", audience === k ? "border-navy bg-navy/5 ring-1 ring-navy" : "border-border")}>
                      <Icon className="h-5 w-5 text-navy" />
                      <span><span className="block text-sm font-bold text-navy">{l}</span><span className="block text-[11px] text-muted-foreground">{n}</span></span>
                    </button>
                  ))}
                </div>
                {audience === "user" && (
                  <div className="mt-2">
                    {who ? (
                      <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2 text-sm">
                        <span><b className="text-navy">{who.full_name || "Customer"}</b> <span className="text-xs text-muted-foreground">{who.email}</span></span>
                        <button type="button" onClick={() => setWho(null)} className="text-xs font-semibold text-navy underline">Change</button>
                      </div>
                    ) : (
                      <>
                        <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2">
                          <Search className="h-4 w-4 text-muted-foreground" />
                          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" className="w-full bg-transparent text-sm outline-none" />
                        </label>
                        {matches.map((u) => (
                          <button key={u.id} type="button" onClick={() => { setWho(u); setQ(""); }} className="mt-1 block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-secondary">
                            <b className="text-navy">{u.full_name || "Customer"}</b> <span className="text-xs text-muted-foreground">{u.email}</span>
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>

              {msg && <p className={cn("rounded-xl px-3 py-2 text-xs font-semibold", msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{msg.text}</p>}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" disabled={!title.trim() || !body.trim() || !!busy} onClick={() => send("test")} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-navy disabled:opacity-50">
                  {busy === "test" ? <DocSpinner className="h-4 w-4" /> : <FlaskConical className="h-4 w-4" />} Send a test to me
                </button>
                <button type="button" disabled={!ready || !!busy} onClick={() => send(audience)} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-50">
                  {busy && busy !== "test" ? <DocSpinner className="h-4 w-4" /> : <Send className="h-4 w-4" />} {audience === "all" ? "Send to all customers" : "Send to this customer"}
                </button>
              </div>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card title="How it looks">
            <div className="rounded-2xl bg-slate-800 p-3">
              <div className="rounded-xl bg-white/95 p-3 shadow">
                <div className="flex items-center gap-2 text-[11px] text-slate-500"><span className="flex h-4 w-4 items-center justify-center rounded bg-navy text-[8px] font-bold text-gold">D</span> DocuFast · now</div>
                <p className="mt-1 text-sm font-bold text-slate-900">{title || "Your title"}</p>
                <p className="text-xs text-slate-700">{body || "Your message appears here."}</p>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Only customers who allowed notifications get it. Keep it useful; too many messages make people turn them off.</p>
          </Card>

          <Card title="Sent" flush>
            {!history ? <p className="p-4 text-xs text-muted-foreground">Loading…</p> : history.length === 0 ? (
              <div className="p-4"><Empty icon={Bell} title="Nothing sent yet" /></div>
            ) : history.map((h, i) => (
              <div key={h.id} className={cn("px-4 py-3", i && "border-t border-border")}>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-navy">{h.title}</p>
                  <Badge tone={h.audience === "all" ? "navy" : h.audience === "test" ? "slate" : "violet"}>{h.audience === "all" ? "Everyone" : h.audience === "test" ? "Test" : "One customer"}</Badge>
                </div>
                <p className="truncate text-xs text-muted-foreground">{h.body}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{when(h.created_at)} · {h.sent_app + h.sent_web} delivered of {h.users}</p>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}

const inputCls = "w-full rounded-xl border border-input bg-white px-3 py-2.5 text-sm outline-none focus:border-gold";
function Field({ label, hint, children }) {
  return (
    <div>
      <div className="mb-1 flex justify-between"><label className="text-xs font-semibold text-foreground">{label}</label>{hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}</div>
      {children}
    </div>
  );
}
