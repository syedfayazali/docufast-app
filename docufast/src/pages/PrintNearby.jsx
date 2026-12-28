import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Building2, LocateFixed, MapPin, Navigation, Printer, ReceiptText, Star, Store } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { ErrorState, SkeletonList, ListRowSkeleton } from "@/components/loaders";
import { listArea, cachedArea, myLocation, lastLocation, savedCity, saveCity, DEFAULT_CITIES, directionsUrl, perPage, km, hoursText, logoUrl, shopState, whenText } from "@/lib/printShops";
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
  // B1 design: shop tile with the full name (wraps, never cut off) and its status, the prices and
  // hours as small tags, then Print and Directions as two equal buttons in their own row.
  const st = shopState(s);
  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-card ${s.featured ? "border-amber-300" : "border-border"} ${st.canOrder ? "" : "opacity-80"}`}>
      <Link to={`/print/${s.slug}`} state={{ shop: s }} className="flex items-start gap-3">
        {s.logo
          ? <img src={logoUrl(s.logo)} alt="" width="46" height="46" loading="lazy" className="h-[46px] w-[46px] shrink-0 rounded-xl border border-border bg-white object-cover" />
          : <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Store className="h-5 w-5" /></span>}
        <span className="min-w-0 flex-1">
          {s.featured && <span className="block text-[10px] font-bold uppercase tracking-wide text-amber-700" title="This shop paid to be shown here. The list below is in the normal order.">Featured · Ad</span>}
          <span className="block break-words font-heading text-[15px] font-extrabold leading-snug text-navy">{s.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
            <span className={`inline-flex items-center gap-1 font-semibold ${{ ok: "text-emerald-700", warn: "text-amber-700", off: "text-slate-500" }[st.tone]}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${{ ok: "bg-emerald-500", warn: "bg-amber-500", off: "bg-slate-400" }[st.tone]}`} />{st.text}
            </span>
            {s.km != null && <span>{km(s.km)}</span>}
            {s.reviews > 0 && <span className="inline-flex items-center gap-0.5"><Stars size="h-3 w-3" />{s.rating}</span>}
            {s.verified && <span className="inline-flex items-center gap-0.5 font-semibold text-sky-800"><BadgeCheck className="h-3 w-3" />Verified</span>}
          </span>
        </span>
      </Link>
      <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] text-muted-foreground">
        <span className="rounded-full bg-secondary px-2.5 py-1">B/W <b className="text-navy dark:text-white">{perPage(s.prices.bw)}</b> a page</span>
        {s.can?.color !== false && <span className="rounded-full bg-secondary px-2.5 py-1">Colour <b className="text-navy dark:text-white">{perPage(s.prices.color)}</b> a page</span>}
        {limitsOf(s).map((l) => <span key={l} className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">{l}</span>)}
        {hoursText(s) && <span className={`rounded-full px-2.5 py-1 ${st.tone === "ok" ? "bg-secondary" : "bg-amber-50 text-amber-900"}`}>{hoursText(s)}</span>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {st.canOrder
          ? <Link to={`/print/${s.slug}/order`} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-navy text-[13.5px] font-bold text-white"><Printer className="h-4 w-4" />{st.later ? `Print · ready ${whenText(st.later)}` : "Print"}</Link>
          : <span className="flex h-11 items-center justify-center rounded-xl bg-slate-100 text-[12.5px] font-semibold text-slate-500">Not taking orders</span>}
        <a href={directionsUrl(s)} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-white text-[13.5px] font-semibold text-navy dark:bg-card dark:text-white"><Navigation className="h-4 w-4" />Directions</a>
      </div>
    </div>
  );
}

// "Showing shops in Mahabubnagar · within 10 km" / "Showing shops in Hyderabad" / picker text.
function areaText(area, pos, locating) {
  if (locating && !area) return "Finding shops around you…";
  if (!area) return pos ? "Using your location" : "Location off";
  if (area.mode === "near") return `Showing shops in ${area.city || "your area"} · within ${area.radiusKm} km of you`;
  if (area.mode === "nearest") return area.city ? `Showing the nearest shops, in ${area.city}` : "Showing the nearest shops";
  if (area.mode === "city") return `Showing shops in ${area.city}`;
  return "Location off";
}

export function CityPicker({ cities, current, onPick, onLocate }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <p className="flex items-center gap-2 font-heading text-[15px] font-bold text-foreground"><Building2 className="h-4 w-4 text-gold" />Choose your city</p>
      <p className="mt-1 text-xs text-muted-foreground">We show only the print shops in your city.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {cities.map((c) => (
          <button key={c.id} onClick={() => onPick(c.id)}
            className={`h-11 rounded-xl text-sm font-semibold ${current === c.id ? "bg-navy text-white" : "border border-border text-navy"}`}>{c.name}</button>
        ))}
      </div>
      {onLocate && <button onClick={onLocate} className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-gold"><LocateFixed className="h-4 w-4" />Use my location instead</button>}
    </div>
  );
}

export default function PrintNearby() {
  // Show what we had last time straight away, then refresh in the background.
  const first = cachedArea();
  const [shops, setShops] = useState(first ? first.shops : null);
  const [area, setArea] = useState(first ? first.area : null);
  const [cities, setCities] = useState(first ? first.cities : DEFAULT_CITIES);
  const [city, setCity] = useState(savedCity);          // picked city (used when location is off, or chosen over it)
  const [byCity, setByCity] = useState(false);          // the customer chose a city instead of their location
  const [picking, setPicking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pos, setPos] = useState(lastLocation);
  const [locating, setLocating] = useState(true);
  const [on, setOn] = useState({});
  const { user } = useAuth();

  const load = async (p, c = city) => {
    setFailed(false);
    try { const r = await listArea(p, c); setShops(r.shops); setArea(r.area); setCities(r.cities); }
    catch { if (!cachedArea()) setFailed(true); }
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

  const pickCity = (id) => { saveCity(id); setCity(id); setByCity(true); setPicking(false); setShops(null); load(null, id); };
  const useLocation = () => {
    setPicking(false); setByCity(false); setLocating(true);
    myLocation().then((p) => { setPos(p); setLocating(false); load(p); });
  };

  const list = useMemo(() => (shops || []).filter((s) => FILTERS.every(([k, , f]) => !on[k] || f(s))), [shops, on]);
  const choose = picking || (area?.mode === "choose" && !locating);
  const usingPos = pos && !byCity;

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title="Print near you" subtitle="Upload, pay, then collect or get it delivered"
        right={user ? <Link to="/prints" className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/[0.12] px-3 text-[12px] font-semibold text-white"><ReceiptText className="h-3.5 w-3.5" />My prints</Link> : null} />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        <div className="flex items-center gap-2.5">
          <button onClick={() => (choose ? null : setPicking(true))} className="flex h-10 min-w-0 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-[13px] font-bold text-navy shadow-card">
            {usingPos ? <LocateFixed className="h-4 w-4 shrink-0 text-gold" /> : <MapPin className="h-4 w-4 shrink-0" />}
            <span className="truncate">{area?.city || (locating ? "Finding you…" : "Choose city")}</span>
          </button>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">
            {shops?.length ? `${shops.length} shop${shops.length > 1 ? "s" : ""} near you` : areaText(area, usingPos, locating)}
          </span>
          {!pos && !locating && <button onClick={useLocation} className="shrink-0 text-[12px] font-semibold text-[#9A5B00]">Use location</button>}
        </div>

        {area?.mode === "nearest" && area.note && !choose && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900">{area.note}</p>
        )}
        {area?.widened && !choose && (
          <p className="px-1 text-xs text-muted-foreground">No shop within a short distance, so we looked a little further.</p>
        )}

        {choose && <CityPicker cities={cities} current={byCity || !pos ? city : null} onPick={pickCity} onLocate={useLocation} />}

        {!choose && (shops?.length || 0) > 3 && <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map(([k, label]) => (
            <button key={k} onClick={() => setOn((o) => ({ ...o, [k]: !o[k] }))}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold ${on[k] ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"}`}>{label}</button>
          ))}
        </div>}

        {choose ? null
          : failed ? <ErrorState title="Couldn't load shops" description="Check your internet and try again." onRetry={() => load(byCity ? null : pos)} />
          : shops === null ? <SkeletonList count={3} as={ListRowSkeleton} />
          : shops.length === 0 ? <EmptyState icon={Printer} title="No DocuFast shop here yet" description="We are adding shops soon. Try another city." />
          : list.length === 0 ? <EmptyState icon={Printer} title="No shops match" description="Try removing a filter." />
          : list.map((s) => <ShopRow key={s.slug} s={s} />)}

        <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
          {!user && <>Sign in before you print to see your orders under My prints. </>}Shops that can print now come first, then the nearest.{(shops || []).some((x) => x.featured) && <> Shops marked “Featured · Ad” paid to be shown on top.</>} Print money goes to the shop; DocuFast handles the online order.
        </p>
      </main>
      <BottomNav />
    </div>
  );
}
