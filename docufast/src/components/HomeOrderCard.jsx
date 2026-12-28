import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { backend } from "@/api/backend";
import StatusBadge from "@/components/StatusBadge";

// "Your order" on Home (B1 design): the newest open application with a 4-step progress bar.
const STEPS = ["Paid", "Review", "Submitted", "Done"];
const STEP_OF = { Submitted: 1, "Under Review": 2, "Action Required": 2, Approved: 3, Completed: 4 };
const OPEN = ["Submitted", "Under Review", "Action Required", "Approved"];

const ago = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
  const days = Math.round(h / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
};

export default function HomeOrderCard({ user, onLoaded }) {
  const [app, setApp] = useState(null);
  useEffect(() => {
    if (!user) return;
    backend.entities.Application.filter({ created_by_id: user.id }, "-updated_date", 10)
      .then((rows) => {
        const open = (rows || []).find((a) => OPEN.includes(a.status));
        setApp(open || null);
        onLoaded?.(rows || []);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  if (!app) return null;
  const at = STEP_OF[app.status] || 1;
  const warn = app.status === "Action Required";
  return (
    <Link to={`/applications/${app.id}`} className="block rounded-2xl border border-border bg-white p-4 shadow-card">
      <span className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Your order</span>
        <StatusBadge status={app.status} />
      </span>
      <span className="mt-1.5 block truncate font-heading text-[16px] font-extrabold text-navy">{app.service_name}</span>
      <span className="block truncate text-[12px] text-muted-foreground">{app.reference || app.id} · updated {ago(app.updated_date || app.created_date)}</span>
      <span className="mt-3 grid grid-cols-4 gap-1.5" aria-label={`Step ${at} of 4`}>
        {STEPS.map((s, i) => (
          <span key={s}>
            <span className={`block h-1.5 rounded-full ${i < at ? (warn && i === at - 1 ? "bg-amber-500" : "bg-gold") : "bg-slate-200"}`} />
            <span className={`mt-1 block text-[10.5px] ${i < 3 ? "" : "text-right"} ${i < at ? "font-semibold text-navy" : "text-muted-foreground"}`}>{s}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}
