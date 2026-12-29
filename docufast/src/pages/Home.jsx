import { catLabel } from "@/lib/labels";
import { t, tf } from "@/lib/i18n";
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Headphones, Calendar, Truck, Printer, FilePlus2, MessageCircle, Sun, Sunset, Moon } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import LiveOrderCard from "@/components/LiveOrderCard";
import BannerCarousel from "@/components/BannerCarousel";
import HomeOrderCard from "@/components/HomeOrderCard";
import OpportunityCard from "@/components/OpportunityCard";
import { listOpen, getPrefs, matchOf } from "@/lib/opportunities";
import AppTour from "@/components/AppTour";
import { backend } from "@/api/backend";
import { categoryList, categoryMeta, loadCategories, sortServices } from "@/lib/catalog";
import { useAuth } from "@/lib/AuthContext";
import { SearchingLoader, SearchNotFound } from "@/components/loaders";
import { fuzzyFilter, serviceFields } from "@/lib/fuzzySearch";
import HomeEffects from "@/components/HomeEffects";
import { periodOf, GREETINGS, OWL_LINE, FESTIVALS, SEASONS, pickLook, cachedHomeLooks, loadHomeLooks, effectsOnHere } from "@/lib/homeLook";



export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  // Short pause after typing so results don't flicker on every key; shows the "searching" picture meanwhile.
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const searching = query.trim() !== "" && query.trim() !== debounced;
  const q = debounced;
  // Jump to the top when a search starts, so results are right under the search box.
  React.useEffect(() => {
    if (query.trim()) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [query.trim() === ""]);  
  const [services, setServices] = useState(null);
  const { isAuthenticated } = useAuth();
  const [catList, setCatList] = useState(categoryList);
  React.useEffect(() => {
    loadCategories(backend).then(setCatList);
    backend.entities.Service.list("display_order", 500)
      .then((rows) => setServices(sortServices(rows.filter((s) => s.active !== false))))
      .catch(() => setServices([]));
  }, []);

  // Only categories that have at least one live service (all of them while the list is loading).
  const categories = services ? catList.filter((c) => services.some((s) => s.category === c.name)) : catList;

  // Forgiving search: plurals, small typos and half-typed words still find the service ("passports", "pasport").
  const found = q ? fuzzyFilter(services || [], q, serviceFields) : null;
  const results = q
    ? found.items
    : categories.map((c) => (services || []).find((s) => s.category === c.name)).filter(Boolean); // one popular service per category
  const closeMatches = !!found?.fuzzy;
  const suggestions = ["Passport", "PAN", "Certificate", "GST", "Property"];
  // Moving hint in the search box: each category, then its first service, one after another.
  const searchHints = categories.flatMap((c) => {
    const first = (services || []).find((s) => s.category === c.name);
    return [catLabel(c.name), ...(first ? [tf(first, "name")] : [])];
  });

  const { user } = useAuth();
  const first = (user?.full_name || "").trim().split(/\s+/)[0];
  const [returning, setReturning] = useState(false);
  // Greeting by the time in India, and the festival or season look behind the header.
  const [now, setNow] = useState(() => new Date());
  React.useEffect(() => { const t2 = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t2); }, []);
  const [looks, setLooks] = useState(() => cachedHomeLooks());
  React.useEffect(() => { loadHomeLooks().then(setLooks).catch(() => {}); }, []);
  const [mine, setMine] = useState(effectsOnHere);
  React.useEffect(() => { const f = () => setMine(effectsOnHere()); window.addEventListener("df-home-effects", f); return () => window.removeEventListener("df-home-effects", f); }, []);
  // Try any look or time on a phone: /home?look=rain&time=owl (only changes what this screen shows).
  const tryOut = React.useMemo(() => { try { const u = new URLSearchParams(window.location.search); return { look: u.get("look"), time: u.get("time") }; } catch { return {}; } }, []);
  const period = GREETINGS[tryOut.time] ? tryOut.time : periodOf(now);
  const look = FESTIVALS[tryOut.look] || SEASONS[tryOut.look] ? tryOut.look
    : looks ? pickLook({ rows: looks.rows, settings: looks.settings, now, customerOn: mine }) : null;
  const nyYear = look === "newyear" ? (looks?.rows || []).find((r) => r.id === "newyear")?.ends_on?.slice(0, 4) : "";
  const badge = FESTIVALS[look] ? t(FESTIVALS[look].badge) + (nyYear ? ` ${nyYear}` : "") : "";
  const TimeIcon = period === "evening" ? Sunset : period === "late" || period === "owl" ? Moon : Sun;
  const greeting = first ? t(GREETINGS[period].named, { name: first }) : t(GREETINGS[period].plain);
  const subline = period === "owl" ? t(OWL_LINE)
    : SEASONS[look]?.line ? t(SEASONS[look].line)
    : first && returning ? t("Welcome back. Passport, PAN, certificates, printing and more.")
    : t("Passport, PAN, certificates, printing and more");
  const [hasOpen, setHasOpen] = useState(false);
  // "New for you": open jobs, scholarships, exams and schemes, the ones that fit first.
  const [opps, setOpps] = useState([]);
  React.useEffect(() => {
    let live = true;
    Promise.all([listOpen(), user ? getPrefs(user.id).catch(() => null) : null]).then(([rows, prefs]) => {
      if (!live) return;
      const list = rows.map((o) => ({ o, m: matchOf(o, prefs) })).filter((x) => x.m.fits !== false);
      list.sort((a, b) => (b.m.fits === true) - (a.m.fits === true) || new Date(b.o.published_at || 0) - new Date(a.o.published_at || 0));
      setOpps(list.slice(0, 6));
    }).catch(() => {});
    return () => { live = false; };
  }, [user]);
  // Quick chips: the most-ordered kinds of service (falls back to the first services if a name is missing).
  const CHIPS = [["Passport", "Passport"], ["PAN card", "PAN"], ["Income certificate", "Income Certificate"], ["Aadhaar PVC", "Aadhaar PVC"]];
  const price = (s) => (Number(s.service_charge) || 0) + (Number(s.other_charges) || 0);
  const TILES = [
    { to: "/services", label: "Start a service", sub: services ? `${services.length} services · ${categories.length} categories` : "All our services", icon: FilePlus2, main: true },
    { to: "/print", label: "Print near you", sub: "Shops around you", icon: Printer, tile: "bg-sky-50 text-sky-700" },
    { to: "/send", label: "Send a parcel", sub: "Book & track", icon: Truck, tile: "bg-amber-50 text-amber-700" },
    { to: "/book-appointment", label: "Book a visit", sub: "Office or call back", icon: Calendar, tile: "bg-violet-50 text-violet-700" },
  ];

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header
        showSearch
        onSearch={setQuery}
        searchValue={query}
        searchPlaceholder={t("Search: passport, PAN, income certificate…")}
        searchHints={searchHints}
        backdrop={look ? <HomeEffects look={look} /> : null}
        intro={!query.trim() && (
          <>
            {badge && <span className="mb-1.5 inline-block rounded-full bg-[#FFC107] px-2.5 py-0.5 text-[11.5px] font-extrabold text-navy">{badge}</span>}
            <h1 className="font-heading text-2xl font-extrabold leading-tight">{greeting}<TimeIcon className="ml-2 inline-block h-5 w-5 align-[-2px] text-[#FFC107]" aria-hidden="true" /></h1>
            <p className="mt-0.5 text-[13px] text-white/75">{subline}</p>
          </>
        )}
        belowSearch={!query.trim() && (
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {CHIPS.map(([label, q2]) => (
              <button key={label} type="button" onClick={() => setQuery(q2)} className="shrink-0 rounded-full bg-white/12 bg-[#163F85] px-3.5 py-2 text-[12.5px] font-semibold text-white">{t(label)}</button>
            ))}
          </div>
        )}
      />
      <main className="mx-auto max-w-5xl px-4 pb-32 pt-4">
        {query.trim() ? (
          /* Search results: name and price straight under the search box */
          <section aria-label="Search results">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {searching || services === null ? t("Searching…") : closeMatches ? t("Closest matches for \"{q}\"", { q }) : t(results.length === 1 ? "1 result for \"{q}\"" : "{n} results for \"{q}\"", { n: results.length, q })}
              </h2>
              <button onClick={() => setQuery("")} className="text-xs font-semibold text-gold">{t("Clear")}</button>
            </div>
            <div className="mt-2">
              {searching || services === null ? (
                <SearchingLoader query={query.trim()} />
              ) : results.length === 0 ? (
                <SearchNotFound
                  query={q}
                  suggestions={suggestions.filter((w) => w.toLowerCase() !== q.toLowerCase())}
                  onPick={setQuery}
                  helpLink={
                    <Link to="/help" className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">
                      <Headphones className="h-4 w-4" /> {t("Ask our team")}
                    </Link>
                  }
                />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
                  {results.map((s, i) => {
                    const { icon: Icon, color } = categoryMeta(s.category);
                    return (
                      <Link key={s.id} to={`/service/${s.id}`} className={`flex items-center gap-3 px-3.5 py-3 ${i ? "border-t border-border" : ""}`}>
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-navy">{tf(s, "name")}</span>
                          <span className="block truncate text-[11.5px] text-muted-foreground">{catLabel(s.category)}</span>
                        </span>
                        <span className="text-sm font-extrabold text-[#9A5B00]">₹{price(s).toLocaleString("en-IN")}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
            <a href="https://wa.me/918374968022" target="_blank" rel="noopener" className="mt-3 flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-3.5 py-3 text-[12.5px] text-emerald-900">
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span><b>{t("Can't find it?")}</b> {t("Ask us on WhatsApp, we'll tell you the price.")}</span>
            </a>
          </section>
        ) : (
        <>
        {/* Returning customer: their open order comes first; otherwise the promotions */}
        {user && <HomeOrderCard user={user} onLoaded={(rows) => { setReturning(rows.length > 0); setHasOpen(rows.some((a) => ["Submitted", "Under Review", "Action Required", "Approved"].includes(a.status))); }} />}
        {!hasOpen && <BannerCarousel />}

        {opps.length > 0 && (
          <section aria-label="New for you" className="mt-5">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="font-heading text-[15px] font-extrabold text-navy">{t("New for you")}</h2>
              <Link to="/updates" className="text-[13px] font-extrabold text-[#9A5B00]">{t("See all")}</Link>
            </div>
            <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2.5 overflow-x-auto px-4 pb-1">
              {opps.map(({ o, m }) => <OpportunityCard key={o.id} o={o} match={m} compact userName={user?.full_name} />)}
            </div>
          </section>
        )}

        <h2 className="mt-5 px-1 font-heading text-[15px] font-extrabold text-navy">{t("What would you like to do?")}</h2>
        <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TILES.map(({ to, label, sub, icon: Icon, tile, main }) => (
            <Link key={to} to={to} className={`flex min-h-[112px] flex-col justify-between rounded-[18px] p-4 shadow-card ${main ? "bg-navy text-white" : "border border-border bg-white text-navy"}`}>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${main ? "bg-gold/20 text-gold" : tile}`}><Icon className="h-[22px] w-[22px]" /></span>
              <span>
                <span className="block text-[15px] font-extrabold leading-tight">{t(label)}</span>
                <span className={`mt-0.5 block text-[11.5px] ${main ? "text-white/70" : "text-muted-foreground"}`}>{t(sub)}</span>
              </span>
            </Link>
          ))}
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          {t("No hidden charges · Independent private service")}
        </p>
        </>
        )}
      </main>
      <LiveOrderCard />
      <AppTour enabled={isAuthenticated} />
      <BottomNav />
    </div>
  );
}
