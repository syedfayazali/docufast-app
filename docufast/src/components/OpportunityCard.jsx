import React from "react";
import { Link } from "react-router-dom";
import { Check, FileText } from "lucide-react";
import { KINDS, daysLeft, fmtDay, opensText, matchText, shareOnWhatsApp } from "@/lib/opportunities";

export function KindTag({ kind }) {
  const k = KINDS[kind] || KINDS.job;
  return <span className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${k.cls}`}>{k.label}</span>;
}
export function DaysLeft({ o }) {
  const n = daysLeft(o);
  const urgent = n <= 7;
  return <span className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${urgent ? "bg-[#FCEBEB] text-[#791F1F]" : "bg-[#FFF4DC] text-[#7A4A00]"}`}>{n === 0 ? "Last day today" : n === 1 ? "1 day left" : `${n} days left`}</span>;
}
export function WaIcon({ className = "h-[18px] w-[18px]" }) {
  return <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2-.2-.2-.4-.3z"/></svg>;
}

/** One post. compact = the narrow card in Home's "New for you" strip. */
export default function OpportunityCard({ o, match, docsLine, compact, userName }) {
  const share = (e) => { e.preventDefault(); e.stopPropagation(); shareOnWhatsApp(o, userName); };
  const mt = match ? matchText(match) : "";
  return (
    <Link to={`/updates/${o.id}`} className={`block rounded-[18px] border border-border bg-white p-3.5 shadow-card ${compact ? "w-[262px] shrink-0" : ""}`}>
      <span className="flex items-center justify-between gap-2"><KindTag kind={o.kind} /><DaysLeft o={o} /></span>
      <span className="mt-2 block font-heading text-[15.5px] font-extrabold leading-tight text-navy">{o.title}</span>
      <span className="mt-1 block truncate text-[12px] text-muted-foreground">
        {compact ? [opensText(o), `Last date ${fmtDay(o.last_date)}`].filter(Boolean).join(" · ") : [o.region, o.who_text].filter(Boolean).join(" · ") || `Last date ${fmtDay(o.last_date)}`}
      </span>
      {mt && <span className="mt-1.5 flex items-center gap-1 text-[11.5px] font-bold text-[#27500A]"><Check className="h-3.5 w-3.5" strokeWidth={3} />{mt}</span>}
      {docsLine && <span className="mt-1 flex items-center gap-1 text-[11.5px] font-bold text-[#9A5B00]"><FileText className="h-3.5 w-3.5" />{docsLine}</span>}
      <span className="mt-2.5 flex gap-2">
        <span className={`flex h-10 flex-1 items-center justify-center rounded-xl text-[13px] font-extrabold ${compact ? "bg-navy text-white" : "bg-gold text-navy"}`}>{compact ? "Apply with DocuFast" : "See details & apply"}</span>
        <button type="button" onClick={share} aria-label={`Share ${o.title} on WhatsApp`} className="flex h-10 w-11 items-center justify-center rounded-xl bg-[#E7F8EE] text-[#0F6E56]"><WaIcon /></button>
      </span>
    </Link>
  );
}
