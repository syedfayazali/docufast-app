import { catLabel } from "@/lib/labels";
import { t, tf } from "@/lib/i18n";
import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { Search, LayoutGrid } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import Footer from "@/components/Footer";
import ServiceCard from "@/components/ServiceCard";
import EmptyState from "@/components/EmptyState";
import { Link } from "react-router-dom";
import { backend } from "@/api/backend";
import { CATEGORIES, categoryNames, categoryMeta, sortServices } from "@/lib/catalog";
import { SkeletonList, ServiceCardSkeleton, SearchNotFound } from "@/components/loaders";

const defaultFilters = ["All", ...CATEGORIES.map((c) => c.name)];

export default function Services() {
  const { category: paramCategory } = useParams();
  const [active, setActive] = useState(paramCategory ? decodeURIComponent(paramCategory) : "All");
  const [query, setQuery] = useState("");
  const [services, setServices] = useState(null);
  const [filters, setFilters] = useState(defaultFilters);

  React.useEffect(() => {
    backend.entities.Service.list("display_order", 100)
      .then((rows) => setServices(sortServices(rows.filter((s) => s.active !== false))))
      .catch(() => setServices([]));
    backend.entities.Category.list("display_order", 100)
      .then((rows) => setFilters(["All", ...categoryNames(rows)]))
      .catch(() => {});
  }, []);

  const filtered = (services || []).filter((s) => {
    const matchCat = active === "All" || s.category === active;
    const matchQuery = !query ||
      [s.name, s.name_te, s.short_description, s.short_description_te, s.category, catLabel(s.category)].filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQuery;
  });

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header title={t("All Services")} />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 shadow-card">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search services")}
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
          {filters.filter((f) => f === "All" || !services || services.some((s) => s.category === f)).map((f) => (
            <button
              key={f}
              onClick={() => setActive(f)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active === f ? "bg-navy text-white" : "border border-border bg-white text-muted-foreground"
              }`}
            >
              {catLabel(f)}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-3">
          {services === null ? (
            <SkeletonList count={4} as={ServiceCardSkeleton} />
          ) : filtered.length === 0 ? (
            query ? (
              <SearchNotFound
                query={query}
                suggestions={["Passport", "PAN", "Certificate", "Deed"].filter((w) => w.toLowerCase() !== query.toLowerCase())}
                onPick={(w) => { setQuery(w); setActive("All"); }}
                helpLink={<Link to="/help" className="mt-5 inline-flex rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">{t("Ask our team")}</Link>}
              />
            ) : (
              <EmptyState icon={LayoutGrid} title={t("No services in this category")} description={t("Try another category.")} />
            )
          ) : active === "All" && !query ? (
            // Everything, grouped under clear category headings
            categoryNames(null).concat([...new Set(filtered.map((s) => s.category))].filter((c) => !CATEGORIES.some((k) => k.name === c)))
              .map((cat) => ({ cat, rows: filtered.filter((s) => s.category === cat) }))
              .filter((g) => g.rows.length)
              .map(({ cat, rows }) => {
                const { icon: Icon, color } = categoryMeta(cat);
                return (
                  <section key={cat} className="space-y-3">
                    <h2 className="flex items-center gap-2 px-1 pt-2 font-heading text-sm font-bold text-navy">
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${color}`}><Icon className="h-4 w-4" /></span>
                      {catLabel(cat)} <span className="text-xs font-medium text-muted-foreground">· {rows.length}</span>
                    </h2>
                    {rows.map((s) => <ServiceCard key={s.id} service={s} />)}
                  </section>
                );
              })
          ) : (
            filtered.map((s) => <ServiceCard key={s.id} service={s} />)
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-muted-foreground">
          {t("* Prices shown are our service charge only. Any official fee is set by the department, is paid by you directly to it, and may change. Each service page links to the official website.")}
        </p>
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
}