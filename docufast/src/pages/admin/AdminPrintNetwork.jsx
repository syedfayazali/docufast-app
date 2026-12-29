import React, { useEffect, useMemo, useState } from "react";
import { Store, Printer, IndianRupee, FileText, AlertTriangle, ExternalLink, MessageSquareText, Wallet, Pencil, X, BadgeCheck, ScanLine } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { Card, Badge, Empty, Tabs, StatGrid, Stat, Table, Row, Cell, SearchBox } from "@/components/admin/ui";
import { ButtonLoader } from "@/components/loaders";
import { supabase } from "@/lib/supabase";
import { dfConfirm } from "@/lib/dialog";

// The print network (print.docufastindia.com), managed from the app's admin. Every call goes through
// /api/print-admin/<route>: this app checks you are an admin, then the print system checks it is this
// app (its own Vercel sign-in) and logs your e-mail. Shop keys and PIN codes never come here.
async function call(route, { method = "GET", body } = {}) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(`/api/print-admin/${route}`, {
    method, headers: { Authorization: `Bearer ${data?.session?.access_token || ""}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The print system answered ${r.status}`);
  return j;
}
const rs = (p) => "₹" + ((Number(p) || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
const OWNER = "https://print.docufastindia.com/owner.html";
const STILL_THERE = ["Delivery & riders", "Printers", "Billing & plans", "Leads", "Print services", "Notify shops"];

export default function AdminPrintNetwork() {
  const [tab, setTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [jobs, setJobs] = useState(null);
  const [partners, setPartners] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [jf, setJf] = useState("all");
  const [edit, setEdit] = useState(null);

  const load = (what) => {
    setErr("");
    if (what === "overview" || what === "shops") call("owner/stats").then(setStats).catch((e) => setErr(e.message));
    if (what === "orders") call("owner/jobs").then((d) => setJobs(d.jobs || [])).catch((e) => setErr(e.message));
    if (what === "payouts") call("owner/partners").then(setPartners).catch((e) => setErr(e.message));
    if (what === "feedback") call("owner/feedback").then((d) => setFeedback(d.feedback || [])).catch((e) => setErr(e.message));
  };
  useEffect(() => { load(tab); }, [tab]);

  const shopName = useMemo(() => Object.fromEntries((stats?.shops || []).map((s) => [s.id, s.name])), [stats]);
  useEffect(() => { if (tab === "orders" && !stats) call("owner/stats").then(setStats).catch(() => {}); }, [tab, stats]);

  return (
    <AdminLayout wide title="Print network" subtitle="Shops, print orders, scans and payouts. Same data as the print owner page.">
      <div className="space-y-4">
        <Tabs value={tab} onChange={setTab} items={[["overview", "Overview"], ["orders", "Orders"], ["shops", "Shops"], ["payouts", "Payouts"], ["feedback", "Feedback"]]} />
        {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{err}</p>}

        {tab === "overview" && <Overview stats={stats} />}
        {tab === "orders" && <Orders jobs={jobs} shopName={shopName} q={q} setQ={setQ} f={jf} setF={setJf} />}
        {tab === "shops" && <Shops stats={stats} onEdit={setEdit} reload={() => load("shops")} setErr={setErr} />}
        {tab === "payouts" && <Payouts data={partners} />}
        {tab === "feedback" && <Feedback rows={feedback} />}

        <Card title="Still on the print owner page" subtitle="These move here next, one at a time">
          <div className="flex flex-wrap gap-2">
            {STILL_THERE.map((s) => <Badge key={s}>{s}</Badge>)}
          </div>
          <a href={OWNER} target="_blank" rel="noopener" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-[#9A5B00]">Open the print owner page <ExternalLink className="h-4 w-4" /></a>
        </Card>
      </div>
      {edit && <PriceSheet shop={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load("shops"); }} />}
    </AdminLayout>
  );
}

function Overview({ stats }) {
  const shops = stats?.shops || [];
  const stuck = shops.reduce((a, s) => a + (s.stuckJobs || 0), 0);
  return (
    <>
      <StatGrid>
        <Stat label="Collected today" value={stats ? rs(stats.todayRevenue) : "…"} icon={IndianRupee} tone="green" loading={!stats} />
        <Stat label="This month" value={stats ? rs(stats.monthRevenue) : "…"} icon={IndianRupee} tone="gold" loading={!stats} />
        <Stat label="Orders today" value={stats ? stats.todayJobs : "…"} icon={FileText} loading={!stats} />
        <Stat label="Printers online" value={stats ? `${stats.printersOnline} / ${stats.printersTotal}` : "…"} icon={Printer} tone={stats && stats.printersOnline ? "green" : "red"} loading={!stats} />
      </StatGrid>
      {stuck > 0 && <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800"><AlertTriangle className="h-4 w-4" />{stuck} paid order{stuck > 1 ? "s" : ""} waiting too long to print. Check Orders.</p>}
      <Table head={["Shop", "City", { label: "Today", right: true }, { label: "This month", right: true }, { label: "Orders today", right: true }, ""]}>
        {shops.map((s) => (
          <Row key={s.id}>
            <Cell><span className="font-semibold text-navy">{s.name}</span>{s.verified_at && <BadgeCheck className="ml-1 inline h-4 w-4 text-sky-600" />}</Cell>
            <Cell>{s.city}</Cell>
            <Cell right>{rs(s.today_revenue)}</Cell>
            <Cell right>{rs(s.month_revenue)}</Cell>
            <Cell right>{s.today_jobs}</Cell>
            <Cell>{!s.active ? <Badge tone="red">Off</Badge> : s.stuckJobs ? <Badge tone="amber">{s.stuckJobs} stuck</Badge> : <Badge tone="green">OK</Badge>}</Cell>
          </Row>
        ))}
      </Table>
      {stats && !shops.length && <Empty icon={Store} title="No shops yet" />}
    </>
  );
}

const JOB_FILTERS = [["all", "All"], ["waiting", "Waiting to print"], ["printed", "Printed"], ["problem", "Problems"], ["scan", "Scans"]];
function jobState(j) {
  if (j.serviceName === "Scan at the shop") return ["Scan", "violet"];
  if (j.printError) return ["Problem", "red"];
  if (j.status === "paid") return ["Waiting", "amber"];
  if (j.status === "on_hold") return ["Pay at counter", "gold"];
  if (j.status === "printed") return [j.toFinish ? "To finish" : "Printed", "green"];
  if (j.status === "pending_payment") return ["Not paid", "slate"];
  return [j.status, "slate"];
}
function Orders({ jobs, shopName, q, setQ, f, setF }) {
  const list = (jobs || []).filter((j) => {
    if (f === "waiting" && !(j.status === "paid" && !j.printError)) return false;
    if (f === "printed" && j.status !== "printed") return false;
    if (f === "problem" && !j.printError) return false;
    if (f === "scan" && j.serviceName !== "Scan at the shop") return false;
    const s = q.trim().toLowerCase();
    return !s || `${j.code} ${j.filename} ${shopName[j.shopId] || ""}`.toLowerCase().includes(s);
  });
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Code, file or shop" className="max-w-xs" />
        <Tabs value={f} onChange={setF} items={JOB_FILTERS} />
      </div>
      {!jobs ? <p className="text-sm text-muted-foreground">Loading…</p> : !list.length ? <Empty icon={FileText} title="No orders here" /> : (
        <Table head={["Order", "Shop", "What", { label: "Amount", right: true }, "Status", "When"]}>
          {list.slice(0, 200).map((j) => {
            const [label, tone] = jobState(j);
            return (
              <Row key={j.code}>
                <Cell><span className="font-mono text-xs font-bold text-navy">{j.code}</span>{j.isTest && <Badge className="ml-1">Test</Badge>}</Cell>
                <Cell className="max-w-[160px] truncate">{shopName[j.shopId] || "—"}</Cell>
                <Cell className="max-w-[260px]"><span className="block truncate">{j.filename}</span>
                  <span className="text-xs text-muted-foreground">{j.pages} pg × {j.copies} · {j.colorMode === "color" ? "Colour" : "B&W"}{j.duplex ? " · both sides" : ""}{j.spiralBooks ? ` · spiral ×${j.spiralBooks}` : ""}{j.laminateSheets ? ` · laminate ×${j.laminateSheets}` : ""}{j.finishWords && !j.spiralBooks && !j.laminateSheets ? ` · ${j.finishWords}` : ""}{j.layoutWords ? ` · ${j.layoutWords}` : ""}</span></Cell>
                <Cell right>{rs(j.amount)}</Cell>
                <Cell><Badge tone={tone}>{label}</Badge>{j.payAtCounter && <Badge className="ml-1">Counter</Badge>}</Cell>
                <Cell className="whitespace-nowrap text-xs text-muted-foreground">{when(j.createdAt)}</Cell>
              </Row>
            );
          })}
        </Table>
      )}
    </>
  );
}

const PRICE_FIELDS = [["bw", "Black & white", true], ["color", "Colour", true], ["duplexBw", "B&W double-sided"], ["duplexColor", "Colour double-sided"], ["glossy", "Glossy photo paper"], ["spiral", "Spiral binding (per book)"], ["laminate", "Lamination (per sheet)"], ["staple", "Stapling (per copy)"], ["fileCover", "File cover (per copy)"], ["hardBind", "Hard binding (per book)"], ["bond", "Bond paper B&W (per side)"], ["bondColor", "Bond paper colour (per side)"], ["legalBw", "Legal B&W (per side)"], ["legalColor", "Legal colour (per side)"], ["a3Bw", "A3 B&W (per side)"], ["a3Color", "A3 colour (per side)"], ["scan", "Scanning (per page)"]];
function Shops({ stats, onEdit, reload, setErr }) {
  const shops = stats?.shops || [];
  const verify = async (s) => {
    if (!(await dfConfirm(s.verified_at ? `Remove the Verified badge from ${s.name}?` : `Mark ${s.name} as verified by DocuFast?`))) return;
    try { await call(`shops/${s.id}`, { method: "PATCH", body: { verified: !s.verified_at } }); reload(); } catch (e) { setErr(e.message); }
  };
  if (!stats) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!shops.length) return <Empty icon={Store} title="No shops yet" />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {shops.map((s) => {
        const p = s.prices || {};
        return (
          <Card key={s.id} title={s.name} subtitle={`${s.city || ""}${s.area ? " · " + s.area : ""}`}
            action={<div className="flex gap-1.5">{!s.active && <Badge tone="red">Off</Badge>}{s.verified_at && <Badge tone="sky">Verified</Badge>}</div>}>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge tone="navy">B&W {rs(p.bw)}</Badge><Badge tone="navy">Colour {rs(p.color)}</Badge>
              {p.glossy ? <Badge>Glossy {rs(p.glossy)}</Badge> : null}
              {p.spiral ? <Badge tone="gold">Spiral {rs(p.spiral)}</Badge> : null}
              {p.laminate ? <Badge tone="gold">Lamination {rs(p.laminate)}</Badge> : null}
              {p.staple ? <Badge tone="gold">Staple {rs(p.staple)}</Badge> : null}
              {p.fileCover ? <Badge tone="gold">File cover {rs(p.fileCover)}</Badge> : null}
              {p.hardBind ? <Badge tone="gold">Hard binding {rs(p.hardBind)}</Badge> : null}
              {p.bond || p.bondColor ? <Badge tone="gold">Bond paper</Badge> : null}
              {p.legalBw || p.legalColor ? <Badge tone="gold">Legal</Badge> : null}
              {p.a3Bw || p.a3Color ? <Badge tone="gold">A3</Badge> : null}
              {p.scan ? <Badge tone="violet"><ScanLine className="h-3 w-3" />Scan {rs(p.scan)}/page</Badge> : <Badge>No scanning</Badge>}
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => onEdit(s)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3 text-xs font-bold text-navy"><Pencil className="h-3.5 w-3.5" />Prices</button>
              <button type="button" onClick={() => verify(s)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3 text-xs font-bold text-navy"><BadgeCheck className="h-3.5 w-3.5" />{s.verified_at ? "Remove verified" : "Mark verified"}</button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function PriceSheet({ shop, onClose, onSaved }) {
  const p0 = shop.prices || {};
  const [v, setV] = useState(Object.fromEntries(PRICE_FIELDS.map(([k]) => [k, p0[k] ? String(p0[k] / 100) : ""])));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const save = async () => {
    setMsg("");
    const prices = {};
    for (const [k, l, req] of PRICE_FIELDS) {
      const t = v[k].trim();
      if (!t) { if (req) return setMsg(`${l} is required.`); prices[k] = null; continue; }
      const n = Math.round(parseFloat(t) * 100);
      if (!Number.isFinite(n) || n < 1) return setMsg(`Check ${l}.`);
      prices[k] = n;
    }
    setBusy(true);
    try { await call(`shops/${shop.id}`, { method: "PATCH", body: { prices } }); onSaved(); }
    catch (e) { setMsg(e.message); setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 md:items-center md:p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><h3 className="font-bold text-navy">Prices · {shop.name}</h3><button type="button" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button></div>
        <p className="mb-3 text-xs text-muted-foreground">In rupees. Leave empty if the shop doesn't offer it. Customers see changes at once.</p>
        <div className="grid grid-cols-2 gap-3">
          {PRICE_FIELDS.map(([k, l]) => (
            <label key={k} className="text-xs font-bold text-navy">{l}
              <input inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} placeholder="not offered" className="mt-1 h-11 w-full rounded-xl border border-input px-3 text-sm font-normal outline-none focus:border-gold" />
            </label>
          ))}
        </div>
        {msg && <p className="mt-3 text-sm font-semibold text-red-700">{msg}</p>}
        <button type="button" onClick={save} disabled={busy} className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-navy text-sm font-bold text-white disabled:opacity-60">{busy ? <ButtonLoader /> : "Save prices"}</button>
      </div>
    </div>
  );
}

function Payouts({ data }) {
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const shops = data.shops || [];
  return (
    <>
      <Table head={["Shop", "Payouts", { label: "Earned", right: true }, { label: "Paid", right: true }, { label: "Due now", right: true }, "Last paid"]}>
        {shops.map((s) => (
          <Row key={s.id}>
            <Cell><span className="font-semibold text-navy">{s.name}</span>{s.upi && <span className="block text-xs text-muted-foreground">UPI {s.upi}</span>}</Cell>
            <Cell>{s.payoutsOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</Cell>
            <Cell right>{rs(s.earned)}</Cell>
            <Cell right>{rs(s.paidOut)}</Cell>
            <Cell right><b className={s.due > 0 ? "text-[#9A5B00]" : ""}>{rs(s.due)}</b></Cell>
            <Cell className="text-xs text-muted-foreground">{s.lastPaidAt ? `${rs(s.lastPaidAmount)} · ${when(s.lastPaidAt)}` : "—"}</Cell>
          </Row>
        ))}
      </Table>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Wallet className="h-4 w-4" />Recording a payout (with its UTR) stays on the print owner page for now.</p>
    </>
  );
}

function Feedback({ rows }) {
  if (!rows) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!rows.length) return <Empty icon={MessageSquareText} title="No feedback yet" text="Feedback sent from DF Shop, DF Rider, the DocuFast app and WhatsApp shows here." />;
  const SRC = { shop: "DF Shop", rider: "DF Rider", customer: "DocuFast app", whatsapp: "WhatsApp" };
  return (
    <Card flush>
      {rows.map((f, i) => (
        <div key={f.id} className={`px-4 py-3 ${i ? "border-t border-border" : ""}`}>
          <div className="flex flex-wrap items-center gap-2"><Badge tone="navy">{SRC[f.source] || f.source}</Badge>{f.rating ? <Badge tone="gold">{"★".repeat(f.rating)}</Badge> : null}{!f.seen && <Badge tone="green">New</Badge>}<span className="text-xs text-muted-foreground">{when(f.created_at || f.createdAt)}</span></div>
          <p className="mt-1 whitespace-pre-line text-sm text-navy">{f.message}</p>
          {(f.name || f.contact) && <p className="mt-0.5 text-xs text-muted-foreground">{[f.name, f.contact].filter(Boolean).join(" · ")}</p>}
        </div>
      ))}
    </Card>
  );
}
