import React from "react";
import { t, tf } from "@/lib/i18n";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { categoryMeta, serviceIcon } from "@/lib/catalog";

export default function ServiceCard({ service }) {
  const total = (Number(service.service_charge) || 0) + (Number(service.other_charges) || 0);
  const Icon = serviceIcon(service);
  const { color } = categoryMeta(service.category);
  return (
    <Link
      to={`/service/${service.id}`}
      className="group flex items-center gap-3 rounded-2xl border border-border bg-white p-4 shadow-card transition-all hover:border-gold/60 hover:shadow-navy"
    >
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-heading text-sm font-semibold leading-snug text-foreground">{tf(service, "name")}</h3>
        <p className="line-clamp-2 text-xs text-muted-foreground">{tf(service, "short_description")}</p>
        {total > 0 && (
          <p className="mt-1 text-[11px] font-semibold text-gold">₹{total} <span className="font-normal text-muted-foreground">{t("DocuFast charge")}</span></p>
        )}
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
