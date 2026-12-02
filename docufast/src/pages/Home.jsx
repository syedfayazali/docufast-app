import { catLabel } from "@/lib/labels";
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, ShieldCheck, Activity, Headphones, ChevronRight, FileText, Plane, ScrollText, Award, Users, Calendar, Truck, Printer } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import LiveOrderCard from "@/components/LiveOrderCard";
import Footer from "@/components/Footer";
import ServiceCard from "@/components/ServiceCard";
import EmptyState from "@/components/EmptyState";
import { backend } from "@/api/backend";
import { Image } from "@/components/ui/image";
import { useAuth } from "@/lib/AuthContext";
import { SkeletonList, ServiceCardSkeleton, SearchingLoader, SearchNotFound } from "@/components/loaders";

const categories = [
  { name: "Certificates", icon: Award, color: "bg-blue-50 text-blue-700" },
  { name: "Passport", icon: Plane, color: "bg-amber-50 text-amber-700" },
  { name: "Deeds", icon: ScrollText, color: "bg-emerald-50 text-emerald-700" },
  { name: "Government Documents", icon: FileText, color: "bg-violet-50 text-violet-700" },
];

export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  // Short pause after typing so results don't flicker on every key; shows the "searching" picture meanwhile.
  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);
  const searching = query.trim() !== "" && query.trim() !== debounced;
  const q = debounced;
  // Jump to the top when a search starts, so results are right under the search box.
  React.useEffect(() => {
    if (query.trim()) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [query.trim() === ""]); // eslint-disable-line react-hooks/exhaustive-deps
  const [services, setServices] = useState(null);
  const [banner, setBanner] = useState(null);
  const { isAuthenticated } = useAuth();
  React.useEffect(() => {
    backend.entities.Service.list("display_order", 50)
      .then((rows) => setServices(rows.filter((s) => s.active !== false)))
      .catch(() => setServices([]));
    backend.entities.Banner.filter({ active: true }, "-display_order", 1)
      .then((rows) => setBanner(rows[0] || null))
      .catch(() => {});
  }, []);

  // Every word must appear somewhere in the service (name, category or description).
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const results = q
    ? (services || []).filter((s) => {
        const text = [s.name, s.category, catLabel(s.category), s.short_description].filter(Boolean).join(" ").toLowerCase();
        return words.every((w) => text.includes(w));
      })
    : (services || []).slice(0, 4);
  const suggestions = ["Passport", "PAN", "Certificate", "Aadhaar", "Property"];

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header showSearch onSearch={setQuery} searchValue={query} />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        {query.trim() ? (
          /* Search results: shown straight under the search box */
          <section aria-label="Search results">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-heading text-base font-bold text-foreground">
                {searching || services === null ? "Searching…" : `${results.length} result${results.length === 1 ? "" : "s"} for "${q}"`}
              </h2>
              <button onClick={() => setQuery("")} className="text-xs font-semibold text-gold">Clear</button>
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
                      <Headphones className="h-4 w-4" /> Ask our team
                    </Link>
                  }
                />
              ) : (
                results.map((s) => <ServiceCard key={s.id} service={s} />)
              )}
            </div>
            <Link to="/services" className="mt-4 block text-center text-xs font-semibold text-gold">Browse all services</Link>
          </section>
        ) : (
        <>
        {/* Promotional banner */}
        {banner && (
          <div
            className="relative mb-4 overflow-hidden rounded-2xl p-5 text-white shadow-card"
            style={{ backgroundColor: banner.bg_color || "#0A1D4D" }}
          >
            {banner.image_url && (
              <>
                <Image src={banner.image_url} fittingType="fill" alt="" className="absolute inset-0 h-full w-full" />
                <div className="absolute inset-0 bg-black/45" />
              </>
            )}
            <div className="relative">
              <h2 className="font-heading text-lg font-bold">{banner.title}</h2>
              {banner.subtitle && <p className="mt-1 text-sm text-white/85">{banner.subtitle}</p>}
              {banner.cta_label && (
                <Link
                  to={banner.cta_link || "/services"}
                  className="mt-3 inline-flex items-center rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-navy"
                >
                  {banner.cta_label}
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Trust banner */}
        <div className="overflow-hidden rounded-2xl bg-navy p-5 text-white">
          <div className="flex items-center gap-2 text-gold">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-sm font-semibold">No Hidden Charges</span>
          </div>
          <p className="mt-1.5 text-sm text-white/75">
            You pay only our service charge. Any official fee is shown separately and paid by you directly to the department.
          </p>
          <p className="mt-2 text-[11px] text-white/60">
            Independent private document-help service. Not a government website and not connected with any government body.
          </p>
        </div>

        {/* DocuFast Delivery */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-white shadow-card">
          <div className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Truck className="h-5 w-5" /></div>
            <div className="min-w-0">
              <p className="font-heading text-sm font-bold text-foreground">DocuFast Delivery</p>
              <p className="text-xs text-muted-foreground">Send documents and parcels anywhere in India. Book and pay online.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 border-t border-border text-sm font-semibold">
            <Link to="/send" className="py-3 text-center text-navy">Send a parcel</Link>
            <Link to="/shipments" className="border-l border-border py-3 text-center text-gold">Track</Link>
          </div>
        </div>

        {/* Print near you */}
        <Link to="/print" className="mt-3 flex items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Printer className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-sm font-bold text-foreground">Print near you <span className="ml-1 rounded bg-gold px-1.5 py-0.5 align-middle text-[10px] font-bold text-navy">NEW</span></p>
            <p className="text-xs text-muted-foreground">Partnered shops around you. Upload, pay, collect or get it delivered.</p>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>

        {/* Categories */}
        <h2 className="mt-6 px-1 font-heading text-base font-bold text-foreground">Service Categories</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.map(({ name, icon: Icon, color }) => (
            <button
              key={name}
              onClick={() => navigate(`/services/${encodeURIComponent(name)}`)}
              className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-white p-4 shadow-card transition-all hover:border-gold/60"
            >
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-xs font-semibold text-foreground">{catLabel(name)}</span>
            </button>
          ))}
        </div>

        {/* Search results / featured */}
        <div className="mt-6 flex items-center justify-between px-1">
          <h2 className="font-heading text-base font-bold text-foreground">
            Featured Services
          </h2>
          <Link to="/services" className="text-xs font-semibold text-gold">View all</Link>
        </div>
        <div className="mt-3 space-y-3">
          {services === null ? (
            <SkeletonList count={3} as={ServiceCardSkeleton} />
          ) : results.length === 0 ? (
            <EmptyState icon={Search} title="No services yet" description="Services will appear here soon." />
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
            <h3 className="font-heading text-sm font-semibold text-foreground">Book an Appointment</h3>
            <p className="text-xs text-muted-foreground">Pick a time to visit us or get a call.</p>
          </div>
          <span className="text-xs font-semibold text-gold">Book Now</span>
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
            <h3 className="font-heading text-sm font-semibold text-foreground">Need Help?</h3>
            <p className="text-xs text-muted-foreground">Talk to DocuFast India support.</p>
          </div>
          <span className="text-xs font-semibold text-gold">Contact Support</span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>
        </>
        )}
      </main>
      <Footer />
      <LiveOrderCard />
      <BottomNav />
    </div>
  );
}