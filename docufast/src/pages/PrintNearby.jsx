import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Building2, LocateFixed, MapPin, Navigation, Printer, ReceiptText, Star } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import EmptyState from "@/components/EmptyState";
import { ErrorState, SkeletonList, ListRowSkeleton } from "@/components/loaders";
import { listArea, cachedArea, myLocation, lastLocation, savedCity, saveCity, DEFAULT_CITIES, directionsUrl, perPage, km, hoursText, photoUrl, logoUrl } from "@/lib/printShops";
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
      <Header title="Print near you" />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-28 pt-4">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-sm shadow-card">
          {usingPos ? <LocateFixed className="h-4 w-4 text-gold" /> : <MapPin className="h-4 w-4 text-muted-foreground" />}
          <span className="flex-1 text-muted-foreground">{areaText(area, usingPos, locating)}</span>
          {!choose && area && <button onClick={() => setPicking(true)} className="text-xs font-semibold text-gold">Change</button>}
          {!pos && !locating && !area && <button onClick={useLocation} className="text-xs font-semibold text-gold">Use location</button>}
        </div>

        {area?.mode === "nearest" && area.note && !choose && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900">{area.note}</p>
        )}
        {area?.widened && !choose && (
          <p className="px-1 text-xs text-muted-foreground">No shop within a short distance, so we looked a little further.</p>
        )}

        {choose && <CityPicker cities={cities} current={byCity || !pos ? city : null} onPick={pickCity} onLocate={useLocation} />}

        {user && (
          <Link to="/prints" className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-sm font-semibold text-navy shadow-card">
            <ReceiptText className="h-4 w-4 text-gold" /><span className="flex-1">My prints</span><span className="text-xs font-normal text-muted-foreground">Codes, status, delivery</span>
          </Link>
        )}

        {!choose && <div className="flex gap-2 overflow-x-auto pb-1">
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
          {!user && <>Sign in before you print to see your orders under My prints. </>}We show only shops in your city. Shops that can print right now come first, then the nearest. Up to 2 nearby shops may pay to show on top; they are marked “Featured · Ad”, and the rest of the list keeps its normal order. Print money goes to the shop; DocuFast handles the online order.
        </p>
      </main>
      <BottomNav />
    </div>
  );
}
