import { catLabel } from "@/lib/labels";
import { fuzzyFilter, serviceFields } from "@/lib/fuzzySearch";
import { t } from "@/lib/i18n";
import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { MessageCircle, LayoutGrid } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import ServiceCard from "@/components/ServiceCard";
import EmptyState from "@/components/EmptyState";
import { Link } from "react-router-dom";
import { backend } from "@/api/backend";
import { categoryNames, categoryMeta, loadCategories, sortServices } from "@/lib/catalog";
import { SkeletonList, ServiceCardSkeleton, SearchNotFound } from "@/components/loaders";


export default function Services() {
  const { category: paramCategory } = useParams();
  const [active, setActive] = useState(paramCategory ? decodeURIComponent(paramCategory) : "All");
  const [query, setQuery] = useState("");
  const [services, setServices] = useState(null);

  React.useEffect(() => {
    backend.entities.Service.list("display_order", 500)
      .then((rows) => setServices(sortServices(rows.filter((s) => s.active !== false))))
      .catch(() => setServices([]));
    loadCategories(backend).then(() => setServices((rows) => (rows ? [...rows] : rows)));
  }, []);

  // Forgiving search (plurals, typos, half words), then the category filter.
  // A short pause after typing, so the list doesn't jump on every letter.
  const [typed, setTyped] = useState("");
  React.useEffect(() => { const t = setTimeout(() => setTyped(query.trim()), 200); return () => clearTimeout(t); }, [query]);
  const filtered = fuzzyFilter(services || [], typed, serviceFields).items.filter((s) => active === "All" || s.category === active);

  const inCategory = active !== "All" && !query;
  const catCount = (services || []).filter((s) => s.category === active).length;
  const pick = (cat) => { setActive(cat); window.scrollTo(0, 0); };

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header
        back={inCategory && !paramCategory ? () => setActive("All") : true}
        title={active === "All" ? t("Start a service") : catLabel(active)}
        subtitle={inCategory ? [services ? t("{n} services", { n: catCount }) : null, categoryMeta(active).blurb].filter(Boolean).join(" · ") : undefined}
        showSearch={!inCategory}
        onSearch={setQuery}
        searchValue={query}
        searchPlaceholder={services ? t("Search {n} services", { n: services.length }) : t("Search services")}
      />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-4">
        {active === "All" && !query && <h2 className="px-1 pb-2.5 text-[11.5px] font-bold uppercase tracking-wider text-muted-foreground">{t("Choose a category")}</h2>}
        {inCategory && (
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-relaxed text-amber-900">
            {t("Any official fee is paid by you to the department. You pay DocuFast only our charge.")}
          </p>
        )}

        <div className="space-y-2.5">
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
            // Category tiles: count and lowest price, like the Home screen's tiles
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {categoryNames().concat([...new Set(filtered.map((s) => s.category))].filter((c) => !categoryNames().includes(c)))
                .map((cat) => ({ cat, rows: filtered.filter((s) => s.category === cat) }))
                .filter((g) => g.rows.length)
                .map(({ cat, rows }) => {
                  const { icon: Icon, color } = categoryMeta(cat);
                  const from = Math.min(...rows.map((r) => (Number(r.service_charge) || 0) + (Number(r.other_charges) || 0)));
                  return (
                    <button key={cat} type="button" onClick={() => pick(cat)} className="flex min-h-[104px] flex-col gap-2 rounded-2xl border border-border bg-white p-3.5 text-left shadow-card hover:border-gold/60">
                      <span className={`flex h-[38px] w-[38px] items-center justify-center rounded-[11px] ${color}`}><Icon className="h-5 w-5" /></span>
                      <span>
                        <span className="block text-[13.5px] font-extrabold leading-tight text-navy">{catLabel(cat)}</span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">{t("{n} services", { n: rows.length })} · <b className="text-[#9A5B00]">{t("from ₹{p}", { p: from.toLocaleString("en-IN") })}</b></span>
                      </span>
                    </button>
                  );
                })}
              <a href="https://wa.me/918374968022" target="_blank" rel="noopener" className="flex min-h-[104px] flex-col gap-2 rounded-2xl bg-navy p-3.5 text-white shadow-card">
                <span className="flex h-[38px] w-[38px] items-center justify-center rounded-[11px] bg-gold/20 text-gold"><MessageCircle className="h-5 w-5" /></span>
                <span><span className="block text-[13.5px] font-extrabold leading-tight">{t("Not sure what you need?")}</span><span className="mt-0.5 block text-[11px] text-white/70">{t("Ask us on WhatsApp")}</span></span>
              </a>
            </div>
          ) : (
            filtered.map((s) => <ServiceCard key={s.id} service={s} />)
          )}
        </div>

        <p className="mt-5 px-2 text-center text-[11px] text-muted-foreground">
          {t("* Prices shown are our service charge only. Any official fee is set by the department, is paid by you directly to it, and may change. Each service page links to the official website.")}
        </p>
      </main>
      <BottomNav />
    </div>
  );
}