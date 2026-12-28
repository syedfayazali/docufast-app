import React from "react";
import { t, tf } from "@/lib/i18n";
import { Link } from "react-router-dom";

/** One service in a list (B1 design): name, one line about it, our charge, and a Start button. */
export default function ServiceCard({ service }) {
  const total = (Number(service.service_charge) || 0) + (Number(service.other_charges) || 0);
  return (
    <Link
      to={`/service/${service.id}`}
      className="group flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3.5 shadow-card transition-colors hover:border-gold/60"
    >
      <div className="min-w-0 flex-1">
        <h3 className="font-heading text-[14.5px] font-extrabold leading-snug text-navy">{tf(service, "name")}</h3>
        {tf(service, "short_description") && <p className="mt-0.5 line-clamp-1 text-[12px] text-muted-foreground">{tf(service, "short_description")}</p>}
        {total > 0 && (
          <p className="mt-1 text-[14px] font-extrabold text-[#9A5B00]">₹{total.toLocaleString("en-IN")} <span className="text-[11px] font-medium text-muted-foreground">{t("DocuFast charge")}</span></p>
        )}
      </div>
      <span className="flex h-11 shrink-0 items-center rounded-xl bg-navy px-4 text-[13px] font-bold text-white group-hover:bg-[#143F86]">{t("Start")}</span>
    </Link>
  );
}
