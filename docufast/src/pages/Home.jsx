import { catLabel } from "@/lib/labels";
import { t, tf } from "@/lib/i18n";
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, ShieldCheck, Headphones, ChevronRight, Calendar, Truck, Printer } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import LiveOrderCard from "@/components/LiveOrderCard";
import BannerCarousel from "@/components/BannerCarousel";
import Footer from "@/components/Footer";
import AppTour from "@/components/AppTour";
import ServiceCard from "@/components/ServiceCard";
import EmptyState from "@/components/EmptyState";
import { backend } from "@/api/backend";
import { categoryList, loadCategories, sortServices } from "@/lib/catalog";
import { useAuth } from "@/lib/AuthContext";
import { SkeletonList, ServiceCardSkeleton, SearchingLoader, SearchNotFound } from "@/components/loaders";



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

  // Every word must appear somewhere in the service (name, category or description).
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const results = q
    ? (services || []).filter((s) => {
        const text = [s.name, s.name_te, s.category, catLabel(s.category), s.short_description, s.short_description_te].filter(Boolean).join(" ").toLowerCase();
        return words.every((w) => text.includes(w));
      })
    : categories.map((c) => (services || []).find((s) => s.category === c.name)).filter(Boolean); // one popular service per category
  const suggestions = ["Passport", "PAN", "Certificate", "GST", "Property"];

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header showSearch onSearch={setQuery} searchValue={query} />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        {query.trim() ? (
          /* Search results: shown straight under the search box */
          <section aria-label="Search results">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-heading text-base font-bold text-foreground">
                {searching || services === null ? t("Searching…") : t(results.length === 1 ? "1 result for \"{q}\"" : "{n} results for \"{q}\"", { n: results.length, q })}
              </h2>
              <button onClick={() => setQuery("")} className="text-xs font-semibold text-gold">{t("Clear")}</button>
            </div>
            <div className="mt-3 space-y-3">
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
                results.map((s) => <ServiceCard key={s.id} service={s} />)
              )}
            </div>
            <Link to="/services" className="mt-4 block text-center text-xs font-semibold text-gold">{t("Browse all services")}</Link>
          </section>
        ) : (
        <>
        {/* Promotions: slide one by one (managed in Admin › Banners) */}
        <BannerCarousel />

        {/* Trust banner */}
        <div className="overflow-hidden rounded-2xl bg-navy p-5 text-white">
          <div className="flex items-center gap-2 text-gold">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-sm font-semibold">{t("No Hidden Charges")}</span>
          </div>
          <p className="mt-1.5 text-sm text-white/75">
            {t("You pay only our service charge. Any official fee is shown separately and paid by you directly to the department.")}
          </p>
          <p className="mt-2 text-[11px] text-white/60">
            {t("Independent private document-help service. Not a government website and not connected with any government body.")}
          </p>
        </div>

        {/* DocuFast Delivery */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-white shadow-card">
          <div className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Truck className="h-5 w-5" /></div>
            <div className="min-w-0">
              <p className="font-heading text-sm font-bold text-foreground">{t("DocuFast Delivery")}</p>
              <p className="text-xs text-muted-foreground">{t("Send documents and parcels anywhere in India. Book and pay online.")}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 border-t border-border text-sm font-semibold">
            <Link to="/send" className="py-3 text-center text-navy">{t("Send a parcel")}</Link>
            <Link to="/shipments" className="border-l border-border py-3 text-center text-gold">{t("Track")}</Link>
          </div>
        </div>

        {/* Print near you */}
        <Link to="/print" className="mt-3 flex items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Printer className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-sm font-bold text-foreground">{t("Print near you")} <span className="ml-1 rounded bg-gold px-1.5 py-0.5 align-middle text-[10px] font-bold text-navy">{t("NEW")}</span></p>
            <p className="text-xs text-muted-foreground">{t("Partnered shops around you. Upload, pay, collect or get it delivered.")}</p>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>

        {/* Categories */}
        <h2 className="mt-6 px-1 font-heading text-base font-bold text-foreground">{t("Service Categories")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {categories.map(({ name, icon: Icon, color, blurb }, i) => (
            <button
              key={name}
              onClick={() => navigate(`/services/${encodeURIComponent(name)}`)}
              className={`flex flex-col items-center gap-2 rounded-2xl border border-border bg-white p-4 text-center shadow-card transition-all hover:border-gold/60 ${
                categories.length % 2 && i === categories.length - 1 ? "col-span-2 sm:col-span-1" : ""}`}
            >
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-xs font-semibold text-foreground">{catLabel(name)}</span>
              <span className="text-[10px] leading-tight text-muted-foreground">{t(blurb)}</span>
            </button>
          ))}
        </div>

        {/* Search results / featured */}
        <div className="mt-6 flex items-center justify-between px-1">
          <h2 className="font-heading text-base font-bold text-foreground">
            {t("Featured Services")}
          </h2>
          <Link to="/services" className="text-xs font-semibold text-gold">{t("View all")}</Link>
        </div>
        <div className="mt-3 space-y-3">
          {services === null ? (
            <SkeletonList count={3} as={ServiceCardSkeleton} />
          ) : results.length === 0 ? (
            <EmptyState icon={Search} title={t("No services yet")} description={t("Services will appear here soon.")} />
          ) : (
            results.map((s) => <ServiceCard key={s.id} service={s} />)
          )}
        </div>

        {/* Book appointment */}
        <Link
          to="/book-appointment"
          className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-card"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/10 text-gold">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-heading text-sm font-semibold text-foreground">{t("Book an Appointment")}</h3>
            <p className="text-xs text-muted-foreground">{t("Pick a time to visit us or get a call.")}</p>
          </div>
          <span className="text-xs font-semibold text-gold">{t("Book Now")}</span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>

        {/* Need help */}
        <Link
          to="/help"
          className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-card"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold/10 text-gold">
            <Headphones className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="font-heading text-sm font-semibold text-foreground">{t("Need Help?")}</h3>
            <p className="text-xs text-muted-foreground">{t("Talk to DocuFast India support.")}</p>
          </div>
          <span className="text-xs font-semibold text-gold">{t("Contact Support")}</span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>
        </>
        )}
      </main>
      <Footer />
      <LiveOrderCard />
      <AppTour enabled={isAuthenticated} />
      <BottomNav />
    </div>
  );
}