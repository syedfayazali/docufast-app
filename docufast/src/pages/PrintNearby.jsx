import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, LocateFixed, MapPin, Navigation, Printer, ReceiptText, Star } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { ErrorState, SkeletonList, ListRowSkeleton } from "@/components/loaders";
import { listShops, cachedShops, myLocation, lastLocation, directionsUrl, perPage, km, hoursText, photoUrl, logoUrl } from "@/lib/printShops";
import { useAuth } from "@/lib/AuthContext";

const FILTERS = [
  ["open", "Open now", (s) => s.openNow !== false],
  ["verified", "Verified", (s) => s.verified],
  ["rated", "4.0 and up", (s) => (s.rating || 0) >= 4],
  ["color", "Colour printing", (s) => s.can?.color !== false],
  ["duplex", "Double-sided", (s) => s.can?.duplex !== false],
];
// What a shop's printer can't do, shown on its card (the print page greys these out too).
export const limitsOf = (s) => [s.can?.color === false && "B&W only", s.can?.duplex === false && "One side only"].filter(Boolean);

export function Stars({ size = "h-3.5 w-3.5" }) {
  return <Star className={`${size} fill-amber-400 text-amber-400`} aria-hidden="true" />;
}

export function ShopRow({ s }) {
  return (
    <div className={`overflow-hidden rounded-2xl border bg-white p-4 shadow-card ${s.featured ? "border-amber-300" : "border-border"} ${s.canPrint ? "" : "opacity-70"}`}>
      <Link to={`/print/${s.slug}`} state={{ shop: s }} className="block">
        {s.photos?.length > 0 && (
          <img src={photoUrl(s.photos[0], 480)} alt={`${s.name} shop`} loading="lazy" decoding="async" width="480" height="128"
            className="-mx-4 -mt-4 mb-3 h-32 w-[calc(100%+2rem)] max-w-none rounded-t-2xl bg-secondary object-cover" />
        )}
        <div className="flex items-start justify-between gap-2">
          {s.logo && <img src={logoUrl(s.logo)} alt="" width="40" height="40" loading="lazy" className="h-10 w-10 shrink-0 rounded-xl border border-border bg-white object-cover" />}
          <div className="min-w-0 flex-1">
            {s.featured && <p className="mb-0.5 text-[10.5px] font-bold uppercase tracking-wide text-amber-700" title="This shop paid to be shown here. The list below is in the normal order.">Featured · Ad</p>}
            <p className="truncate font-heading text-[15px] font-bold text-foreground">{s.name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              {s.km != null && <span>{km(s.km)}</span>}
              {s.km != null && s.reviews > 0 && <span>·</span>}
              {s.reviews > 0 && <span className="inline-flex items-center gap-0.5"><Stars />{s.rating} ({s.reviews} reviews)</span>}
            </p>
          </div>
          {s.verified && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800"><BadgeCheck className="h-3.5 w-3.5" />Verified</span>}
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs">
          <span className={`h-2 w-2 rounded-full ${s.canPrint ? "bg-emerald-500" : "bg-slate-400"}`} />
          <span className={s.canPrint ? "font-semibold text-emerald-700" : "font-semibold text-slate-500"}>
            {s.canPrint ? "Online now" : s.openNow === false ? "Closed" : "Printer offline"}
          </span>
          {s.hours && <span className="text-muted-foreground">· {hoursText(s)}</span>}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">B&amp;W {perPage(s.prices.bw)}{s.can?.color === false ? "" : ` · Colour ${perPage(s.prices.color)}`} per page</p>
        {limitsOf(s).length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {limitsOf(s).map((l) => <span key={l} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{l}</span>)}
          </div>
        )}
      </Link>
      {s.canPrint ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to={`/print/${s.slug}/order`} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-navy text-sm font-semibold text-white"><Printer className="h-4 w-4" />Print here</Link>
          <a href={directionsUrl(s)} target="_blank" rel="noreferrer" className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border text-sm font-semibold text-navy"><Navigation className="h-4 w-4" />Directions</a>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Not taking orders right now. Try the shops above.</p>
      )}
    </div>
  );
}

export default function PrintNearby() {
  // Show what we had last time straight away, then refresh in the background.
  const [shops, setShops] = useState(cachedShops);
  const [failed, setFailed] = useState(false);
  const [pos, setPos] = useState(lastLocation);
  const [locating, setLocating] = useState(true);
  const [on, setOn] = useState({});
  const { user } = useAuth();

  const load = async (p) => {
    setFailed(false);
    try { setShops(await listShops(p)); } catch { if (!cachedShops()) setFailed(true); }
  };
  useEffect(() => {
    // Don't wait for GPS: load now (with the last known position, if any), re-sort when the fix arrives.
    const start = lastLocation();
    load(start);
    myLocation().then((p) => {
      setLocating(false);
      if (!p) return;
      setPos(p);
      if (!start || Math.abs(p.lat - start.lat) > 0.002 || Math.abs(p.lng - start.lng) > 0.002) load(p);
    });
  }, []);

  const list = useMemo(() => (shops || []).filter((s) => FILTERS.every(([k, , f]) => !on[k] || f(s))), [shops, on]);

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header title="Print near you" />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-sm shadow-card">
          {pos ? <LocateFixed className="h-4 w-4 text-gold" /> : <MapPin className="h-4 w-4 text-muted-foreground" />}
          <span className="flex-1 text-muted-foreground">{locating ? "Finding shops around you…" : pos ? "Using your location" : "Location off. Showing all shops."}</span>
          {!pos && !locating && <button onClick={() => { setLocating(true); myLocation().then((p) => { setPos(p); setLocating(false); load(p); }); }} className="text-xs font-semibold text-gold">Use location</button>}
        </div>

        {user && (
          <Link to="/prints" className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-sm font-semibold text-navy shadow-card">
            <ReceiptText className="h-4 w-4 text-gold" /><span className="flex-1">My prints</span><span className="text-xs font-normal text-muted-foreground">Codes, status, delivery</span>
          </Link>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map(([k, label]) => (
            <button key={k} onClick={() => setOn((o) => ({ ...o, [k]: !o[k] }))}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${on[k] ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"}`}>{label}</button>
          ))}
        </div>

        {failed ? <ErrorState title="Couldn't load shops" description="Check your internet and try again." onRetry={() => load(pos)} />
          : shops === null ? <SkeletonList count={3} as={ListRowSkeleton} />
          : list.length === 0 ? <EmptyState icon={Printer} title="No shops match" description="Try removing a filter." />
          : list.map((s) => <ShopRow key={s.slug} s={s} />)}

        <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
          {!user && <>Sign in before you print to see your orders under My prints. </>}Shops that can print right now come first, then the nearest. Up to 2 nearby shops may pay to show on top; they are marked “Featured · Ad”, and the rest of the list keeps its normal order. Print money goes to the shop; DocuFast handles the online order.
        </p>
      </main>
      <BottomNav />
    </div>
  );
}
