import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Check, ExternalLink } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { DetailSkeleton } from "@/components/loaders";
import { KindTag, DaysLeft, WaIcon } from "@/components/OpportunityCard";
import { useAuth } from "@/lib/AuthContext";
import { backend } from "@/api/backend";
import { listMyDocuments } from "@/lib/myDocuments";
import { getOpportunity, getPrefs, matchOf, matchText, docStatus, fmtDay, opensText, shareOnWhatsApp, daysLeft } from "@/lib/opportunities";

const price = (s) => (Number(s?.service_charge) || 0) + (Number(s?.other_charges) || 0);

export default function UpdateDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [o, setO] = useState(undefined);
  const [prefs, setPrefs] = useState(null);
  const [myDocs, setMyDocs] = useState(null);
  const [services, setServices] = useState({});

  useEffect(() => { getOpportunity(id).then((r) => setO(r || null)).catch(() => setO(null)); }, [id]);
  useEffect(() => {
    if (!user) return;
    getPrefs(user.id).then(setPrefs).catch(() => {});
    listMyDocuments().then(setMyDocs).catch(() => setMyDocs([]));
  }, [user]);
  useEffect(() => {
    if (!o) return;
    const ids = [o.service_id, ...(o.required_docs || []).map((d) => d.service_id)].filter(Boolean);
    if (!ids.length) return;
    backend.entities.Service.filter({ id: ids }).then((rows) => setServices(Object.fromEntries(rows.filter((r) => r.active !== false).map((r) => [r.id, r])))).catch(() => {});
  }, [o]);

  const docs = useMemo(() => (o ? docStatus(o.required_docs, myDocs) : []), [o, myDocs]);
  if (o === undefined) return <div className="min-h-screen bg-secondary/40"><Header back title="Update" /><main className="mx-auto max-w-3xl px-4 pt-4"><DetailSkeleton /></main><BottomNav /></div>;
  if (!o || daysLeft(o) < 0) {
    return (
      <div className="min-h-screen bg-secondary/40">
        <Header back="/updates" title="Update" />
        <main className="mx-auto max-w-md px-4 pt-6 text-center">
          <div className="rounded-2xl border border-border bg-white p-6 shadow-card">
            <p className="font-heading text-base font-extrabold text-navy">This update has closed</p>
            <p className="mt-1 text-sm text-muted-foreground">The last date has passed or it was taken down.</p>
            <Link to="/updates" className="mt-4 inline-flex rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">See open updates</Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }
  const m = matchOf(o, prefs);
  const main = o.service_id ? services[o.service_id] : null;
  const ready = docs.filter((d) => d.have).length;
  const countable = docs.filter((d) => !d.office).length;
  const missing = docs.filter((d) => !d.office && !d.have && d.service_id && services[d.service_id]);
  const total = price(main) + missing.reduce((n, d) => n + price(services[d.service_id]), 0);
  const apply = () => {
    if (main) return navigate(`/service/${main.id}`);
    const text = `Hi DocuFast, please help me apply for: ${o.title} (last date ${fmtDay(o.last_date)}).`;
    window.open(`https://wa.me/918374968022?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back="/updates" title={o.title} subtitle={[o.authority, o.region].filter(Boolean).join(" · ")} />
      <main className="mx-auto max-w-3xl space-y-2.5 px-4 pb-48 pt-4">
        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex items-center justify-between"><KindTag kind={o.kind} /><DaysLeft o={o} /></div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-secondary/70 px-3 py-2.5"><p className="text-[11px] text-muted-foreground">Applications</p><p className="text-[15px] font-extrabold text-navy">{opensText(o) || "Open now"}</p></div>
            <div className="rounded-xl bg-[#FCEBEB] px-3 py-2.5"><p className="text-[11px] text-[#791F1F]">Last date</p><p className="text-[15px] font-extrabold text-[#791F1F]">{fmtDay(o.last_date)}</p></div>
          </div>
          {o.who_text && <p className="mt-2.5 text-[13px] text-navy"><b>Who can apply:</b> {o.who_text}</p>}
          {matchText(m) && <p className="mt-1 flex items-center gap-1 text-[12px] font-bold text-[#27500A]"><Check className="h-3.5 w-3.5" strokeWidth={3} />{matchText(m)}</p>}
          {m.fits === false && <p className="mt-1 text-[12px] font-bold text-[#9A3E0B]">This may not fit your age, education or district. Check the official notice.</p>}
          {o.body && <p className="mt-2.5 whitespace-pre-line text-[13px] leading-relaxed text-muted-foreground">{o.body}</p>}
        </section>

        {docs.length > 0 && (
          <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
            <div className="flex items-baseline justify-between">
              <h2 className="font-heading text-[15px] font-extrabold text-navy">Documents you need</h2>
              {user && countable > 0 && <span className="text-[12px] font-extrabold text-[#0F6E56]">{ready} of {countable} ready</span>}
            </div>
            {user && countable > 0 && <div className="mb-1 mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[#0F6E56]" style={{ width: `${Math.round((ready / countable) * 100)}%` }} /></div>}
            <ul className="divide-y divide-border">
              {docs.map((d) => {
                const svc = d.service_id ? services[d.service_id] : null;
                return (
                  <li key={d.name} className="flex items-center gap-3 py-2.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${d.have ? "bg-[#0F6E56]" : d.office ? "bg-slate-400" : "bg-[#C2410C]"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-extrabold text-navy">{d.name}</span>
                      <span className="block truncate text-[11.5px] text-muted-foreground">{d.have ? `In My Documents · ${d.have.title}` : d.office ? "We take it at the office" : !user ? "Sign in to check My Documents" : svc ? "Not in My Documents" : "Not in My Documents · bring or upload it"}</span>
                    </span>
                    {d.have ? <span className="flex items-center gap-1 text-[12px] font-extrabold text-[#0F6E56]"><Check className="h-4 w-4" strokeWidth={3} />Ready</span>
                      : d.office ? <span className="text-[12px] font-extrabold text-muted-foreground">At office</span>
                      : svc ? <Link to={`/service/${svc.id}`} className="flex h-9 shrink-0 items-center whitespace-nowrap rounded-[10px] bg-gold px-3 text-[12px] font-extrabold text-navy">Get it · ₹{price(svc)}</Link>
                      : null}
                  </li>
                );
              })}
            </ul>
            {missing.length > 0 && daysLeft(o) <= 30 && (
              <p className="mt-1.5 flex items-start gap-2 rounded-xl bg-[#FFF4DC] px-3 py-2.5 text-[11.5px] font-bold leading-snug text-[#7A4A00]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Certificates take time. Order them today so they are ready before the last date.
              </p>
            )}
          </section>
        )}

        {(main || missing.length > 0) && (
          <section className="rounded-2xl border border-border bg-white p-4 text-[13px] shadow-card">
            <h2 className="font-heading text-[14.5px] font-extrabold text-navy">What it costs with DocuFast</h2>
            {main && <div className="mt-2 flex justify-between"><span className="text-muted-foreground">{main.name}</span><b>₹{price(main)}</b></div>}
            {missing.map((d) => <div key={d.name} className="mt-1 flex justify-between"><span className="text-muted-foreground">{services[d.service_id].name}</span><b>₹{price(services[d.service_id])}</b></div>)}
            <div className="mt-2 flex justify-between border-t border-border pt-2 text-[14.5px] font-extrabold text-navy"><span>Total DocuFast charge</span><span className="text-[#9A5B00]">₹{total}</span></div>
            <p className="mt-1 text-[11px] text-muted-foreground">Official fees, if any, are paid by you to the department.</p>
          </section>
        )}

        <a href={o.official_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-2xl border border-border bg-white px-4 py-3.5 text-[13px] font-extrabold text-navy shadow-card">
          <ExternalLink className="h-4 w-4 text-gold" />Official notice
          <span className="ml-auto truncate text-[11.5px] font-normal text-muted-foreground">{o.official_url.replace(/^https:\/\/(www\.)?/, "").split("/")[0]}</span>
        </a>
        <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">DocuFast India is a private service and is not the recruiting or awarding body. Check the official notice for the final dates and rules.</p>
      </main>

      <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 px-4">
        <div className="mx-auto flex max-w-3xl gap-2">
          <button onClick={() => shareOnWhatsApp(o, user?.full_name)} aria-label="Share on WhatsApp" className="flex h-[52px] w-14 items-center justify-center rounded-[14px] bg-[#E7F8EE] text-[#0F6E56] shadow-navy"><WaIcon className="h-6 w-6" /></button>
          <button onClick={apply} className="flex h-[52px] flex-1 flex-col items-center justify-center rounded-[14px] bg-navy text-white shadow-navy">
            <span className="text-[15px] font-bold">{main ? "Apply with DocuFast" : "Ask DocuFast to apply"}</span>
            {main && <span className="text-[11px] text-white/70">₹{price(main)}{missing.length ? ` · get ${missing.length} certificate${missing.length > 1 ? "s" : ""} above` : ""}</span>}
          </button>
        </div>
      </div>
      <BottomNav />
    </div>
  );
}
