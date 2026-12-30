import React from "react";
import { t, tf } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const statusStyles = {
  Draft: "bg-amber-50 text-amber-700",
  Checking: "bg-blue-50 text-blue-700",
  Submitted: "bg-blue-50 text-blue-700",
  "Under Review": "bg-amber-50 text-amber-700",
  "Action Required": "bg-orange-50 text-orange-700",
  Approved: "bg-emerald-50 text-emerald-700",
  Completed: "bg-emerald-100 text-emerald-800",
  Rejected: "bg-red-50 text-red-700",
  Cancelled: "bg-secondary text-muted-foreground",
};

// "Draft" is how the database stores an application that has not been paid for yet.
// "Checking" is a high-value application our team checks before asking for payment.
export const statusLabel = (status) => t(status === "Draft" ? "Awaiting Payment" : status === "Checking" ? "Checking documents" : status);

export default function StatusBadge({ status, className }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold",
        statusStyles[status] || statusStyles.Draft,
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {statusLabel(status)}
    </span>
  );
}