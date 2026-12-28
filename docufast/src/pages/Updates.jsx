import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Megaphone, UserRound } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { SkeletonList } from "@/components/loaders";
import OpportunityCard from "@/components/OpportunityCard";
import { useAuth } from "@/lib/AuthContext";
import { listOpen, getPrefs, matchOf } from "@/lib/opportunities";

const FILTERS = [["for-you", "For you"], ["job", "Jobs"], ["scholarship", "Scholarships"], ["exam", "Exams"], ["scheme", "Schemes"], ["all", "All"]];

export default function Updates() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState(null);
  const [prefs, setPrefs] = useState(undefined);
  useEffect(() => { listOpen().then(setRows).catch(() => setRows([])); }, []);
  useEffect(() => { if (user) getPrefs(user.id).then(setPrefs).catch(() => setPrefs(null)); else setPrefs(null); }, [user]);
  const f = params.get("f") || (prefs ? "for-you" : "all");

  const shown = useMemo(() => {
    const list = (rows || []).map((o) => ({ o, m: matchOf(o, prefs) }));
    if (f === "for-you") return list.filter((x) => x.m.fits !== false);
    if (f === "all") return list;
    return list.filter((x) => x.o.kind === f);
  }, [rows, prefs, f]);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title="Updates" subtitle="Jobs, scholarships, exams and schemes" />
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-3.5">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="tablist">
          {FILTERS.filter(([k]) => k !== "for-you" || user).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={f === k} onClick={() => setParams({ f: k }, { replace: true })}
              className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-extrabold ${f === k ? "bg-navy text-white" : "border border-border bg-white text-navy"}`}>{label}</button>
          ))}
        </div>

        <div className="mt-3 space-y-2.5">
          {rows === null ? <SkeletonList count={3} />
            : shown.length === 0 ? (
              <EmptyState icon={Megaphone} title={f === "for-you" ? "Nothing that fits you right now" : "No open updates here"}
                description={f === "for-you" ? "We will tell you when something new fits. You can also see all updates." : "New jobs, scholarships and exams appear here as soon as they open."}
                action={f !== "all" ? <button onClick={() => setParams({ f: "all" })} className="rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">See all updates</button> : null} />
            ) : shown.map(({ o, m }) => <OpportunityCard key={o.id} o={o} match={m} userName={user?.full_name} />)}
        </div>

        {user && (
          <Link to="/updates/for-you" className="mt-3 flex items-center gap-2.5 rounded-2xl border border-[#F3D9A4] bg-[#FFF4DC] px-3.5 py-3 text-[12.5px] font-bold leading-snug text-[#7A4A00]">
            <UserRound className="h-5 w-5 shrink-0" />
            <span className="flex-1">{prefs ? "Showing what fits you. Change your age, education or district" : "Tell us your age, education and district once to see only what fits you"}</span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
        <p className="mt-4 px-1 text-center text-[11px] leading-relaxed text-muted-foreground">
          DocuFast India is a private service and is not the recruiting or awarding body. Always check the official notice linked on each update.
        </p>
      </main>
      <BottomNav />
    </div>
  );
}
