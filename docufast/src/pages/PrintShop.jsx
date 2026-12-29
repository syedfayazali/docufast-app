import React, { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { BadgeCheck, MapPin, Navigation, Phone, Printer, Star, Truck } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { ErrorState, DetailSkeleton } from "@/components/loaders";
import { getShop, cachedShop, directionsUrl, perPage, hoursText, photoUrl, logoUrl, shopState, whenText } from "@/lib/printShops";

const day = (d) => {
  const n = Math.round((Date.now() - new Date(d)) / 86400000);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n < 7 ? `${n} days ago` : n < 30 ? `${Math.round(n / 7)} week${n < 14 ? "" : "s"} ago` : new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const initials = (n) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export default function PrintShop() {
  const { slug } = useParams();
  const { state } = useLocation();
  // Paint at once from the list we came from (or the session cache); the full page (reviews) fills in after.
  const [s, setS] = useState(() => cachedShop(slug) || state?.shop || null);
  const [failed, setFailed] = useState(false);
  const load = () => getShop(slug).then((j) => { setS(j.shop); setFailed(false); }).catch(() => { if (!cachedShop(slug)) setFailed(true); });
  useEffect(() => { load(); }, [slug]);

  if (failed) return <div className="min-h-screen bg-secondary/40"><Header title="Shop details" /><main className="mx-auto max-w-xl px-4 pt-4"><ErrorState title="Shop not found" description="It may no longer be listed." onRetry={load} /></main><BottomNav /></div>;
  if (!s) return <div className="min-h-screen bg-secondary/40"><Header title="Shop details" /><main className="mx-auto max-w-xl px-4 pt-4"><DetailSkeleton /></main><BottomNav /></div>;

  const total = (s.breakdown || []).reduce((a, b) => a + b.count, 0) || 1;
  const noColor = s.can?.color === false, noDuplex = s.can?.duplex === false;
  const st = shopState(s);
  const priceRows = [
    ["Black & white", s.prices.bw],
    ["Colour", noColor ? null : s.prices.color],
    !noDuplex && s.prices.duplexBw && ["B&W double-sided", s.prices.duplexBw],
    !noDuplex && !noColor && s.prices.duplexColor && ["Colour double-sided", s.prices.duplexColor],
    s.prices.glossy && ["Glossy photo paper", s.prices.glossy],
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title="Shop details" />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        {s.photos?.length > 0 && (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4">
            {s.photos.map((u, i) => (
              <img key={u} src={photoUrl(u, 800)} alt={`${s.name} photo ${i + 1}`} loading={i ? "lazy" : "eager"} decoding="async"
                className={`h-48 shrink-0 bg-secondary snap-center rounded-2xl border border-border object-cover ${s.photos.length === 1 ? "w-full" : "w-[85%]"}`} />
            ))}
          </div>
        )}
        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex items-start gap-3">
            {s.logo && <img src={logoUrl(s.logo)} alt="" loading="lazy" decoding="async" width="52" height="52" className="h-13 w-13 shrink-0 rounded-2xl border border-border bg-white object-cover" style={{ width: 52, height: 52 }} />}
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-gold">Partnered shop</p>
              <h1 className="mt-0.5 break-words font-heading text-xl font-extrabold leading-tight text-navy">{s.name}</h1>
            </div>
          </div>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{[s.address || s.area, s.city].filter(Boolean).join(", ")}{hoursText(s) ? ` · ${hoursText(s)}` : ""}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${{ ok: "bg-emerald-50 text-emerald-700", warn: "bg-amber-50 text-amber-800", off: "bg-slate-100 text-slate-600" }[st.tone]}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${{ ok: "bg-emerald-500", warn: "bg-amber-500", off: "bg-slate-400" }[st.tone]}`} />{st.tone === "ok" ? "Online now" : st.text}
            </span>
            {s.verified && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800"><BadgeCheck className="h-3.5 w-3.5" />Verified by DocuFast</span>}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link to={st.canOrder ? `/print/${s.slug}/order` : "#"} aria-disabled={!st.canOrder} onClick={(e) => { if (!st.canOrder) e.preventDefault(); }}
              className={`col-span-2 flex h-12 items-center justify-center gap-1.5 rounded-xl text-[15px] font-bold ${st.canOrder ? "bg-gold text-navy" : "pointer-events-none bg-secondary text-muted-foreground"}`}><Printer className="h-4 w-4" />{!st.canOrder ? "Not taking orders now" : st.later ? `Order now · prints ${whenText(st.later)}` : "Print here"}</Link>
            {st.later && <p className="col-span-2 -mt-1 text-center text-[11.5px] text-amber-800">{hoursText(s)}. Send your files now; they print by themselves when the shop is back.</p>}
            <a href={directionsUrl(s)} target="_blank" rel="noreferrer" className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border text-sm font-semibold text-navy dark:text-white ${s.phone ? "" : "col-span-2"}`}><Navigation className="h-4 w-4" />Directions</a>
            {s.phone && <a href={`tel:${s.phone}`} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border text-sm font-semibold text-navy dark:text-white"><Phone className="h-4 w-4" />Call shop</a>}
          </div>
          <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900"><Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Collect from the shop, or choose doorstep delivery by a DocuFast executive when you pay (Mahabubnagar town).</p>
        </section>

        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <h2 className="mb-2 font-heading text-sm font-bold">Prices</h2>
          {priceRows.map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-border py-2 text-sm last:border-0"><span className="text-muted-foreground">{k}</span>{v == null ? <span className="text-xs font-semibold text-slate-500">Not available here</span> : <span className="font-semibold">{perPage(v)} per page</span>}</div>
          ))}
          {(s.prices.spiral || s.prices.laminate || s.prices.staple || s.prices.fileCover || s.prices.hardBind) && (
            <>
              <p className="mb-1 mt-3 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Finishing</p>
              {s.prices.spiral && <div className="flex justify-between border-b border-border py-2 text-sm"><span className="text-muted-foreground">Spiral binding</span><span className="font-semibold">{perPage(s.prices.spiral)} per book</span></div>}
              {s.prices.staple && <div className="flex justify-between border-b border-border py-2 text-sm"><span className="text-muted-foreground">Staple</span><span className="font-semibold">{perPage(s.prices.staple)} per copy</span></div>}
              {s.prices.fileCover && <div className="flex justify-between border-b border-border py-2 text-sm"><span className="text-muted-foreground">File cover</span><span className="font-semibold">{perPage(s.prices.fileCover)} per copy</span></div>}
              {s.prices.hardBind && <div className="flex justify-between border-b border-border py-2 text-sm"><span className="text-muted-foreground">Hard binding</span><span className="font-semibold">{perPage(s.prices.hardBind)} per book</span></div>}
              {s.prices.laminate && <div className="flex justify-between py-2 text-sm"><span className="text-muted-foreground">Lamination</span><span className="font-semibold">{perPage(s.prices.laminate)} per sheet</span></div>}
            </>
          )}
          {[["Bond paper", s.prices.bond, s.prices.bondColor, true], ["Legal size", s.prices.legalBw, s.prices.legalColor, (s.can?.papers || []).includes("legal")], ["A3 size", s.prices.a3Bw, s.prices.a3Color, (s.can?.papers || []).includes("a3")]].some(([, b, c, ok]) => ok && (b || c)) && (
            <>
              <p className="mb-1 mt-3 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Other paper</p>
              {[["Bond paper", s.prices.bond, s.prices.bondColor, true], ["Legal size", s.prices.legalBw, s.prices.legalColor, (s.can?.papers || []).includes("legal")], ["A3 size", s.prices.a3Bw, s.prices.a3Color, (s.can?.papers || []).includes("a3")]].filter(([, b, c, ok]) => ok && (b || c)).map(([name, b, c]) => (
                <div key={name} className="flex justify-between border-b border-border py-2 text-sm last:border-0"><span className="text-muted-foreground">{name}</span><span className="font-semibold">{[b ? `B&W ${perPage(b)}` : "", c ? `colour ${perPage(c)}` : ""].filter(Boolean).join(", ")} per side</span></div>
              ))}
            </>
          )}
          {s.can?.hand && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600">Both sides: this shop prints the fronts, then turns the sheets for the backs.</p>}
          {(noColor || noDuplex) && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600">This shop prints {noColor ? "black & white only" : ""}{noColor && noDuplex ? ", " : ""}{noDuplex ? "on one side only" : ""}.{noColor ? " Passport photos and photo collages need a colour printer." : ""}</p>}
        </section>

        <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
          {s.reviews ? (
            <>
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <p className="font-heading text-3xl font-extrabold text-navy">{s.rating}</p>
                  <p className="flex justify-center">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`h-3.5 w-3.5 ${i <= Math.round(s.rating) ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />)}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{s.reviews} reviews, all from paid orders</p>
                </div>
                <div className="flex-1 space-y-1">
                  {(s.breakdown || []).map((b) => (
                    <div key={b.stars} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="w-2">{b.stars}</span>
                      <span className="h-1.5 flex-1 rounded-full bg-secondary"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(b.count / total) * 100}%` }} /></span>
                      <span className="w-8 text-right">{Math.round((b.count / total) * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <h3 className="mb-1 mt-4 text-sm font-bold">Recent reviews</h3>
              {!s.recent && [0, 1].map((i) => <div key={i} className="border-t border-border py-3"><div className="h-8 w-2/3 animate-pulse rounded-lg bg-secondary" /><div className="mt-2 h-3 w-full animate-pulse rounded bg-secondary" /></div>)}
              {(s.recent || []).filter((r) => r.body).slice(0, 10).map((r, i) => (
                <div key={i} className="border-t border-border py-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy/10 text-xs font-bold text-navy">{initials(r.name)}</span>
                    <div className="flex-1"><p className="text-sm font-semibold">{r.name}</p><p className="text-[11px] text-muted-foreground">{day(r.at)} · Verified print</p></div>
                    <span className="flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-3 w-3 ${n <= r.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />)}</span>
                  </div>
                  <p className="mt-1.5 text-sm">{r.body}</p>
                  {r.reply && <p className="mt-1.5 rounded-lg bg-secondary px-3 py-2 text-xs"><b>Shop replied:</b> {r.reply}</p>}
                </div>
              ))}
            </>
          ) : <p className="text-sm text-muted-foreground">No reviews yet.</p>}
          <p className="mt-2 text-[11px] text-muted-foreground">Only customers who paid for a print through DocuFast can leave a review. The shop can reply but cannot remove it.</p>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
