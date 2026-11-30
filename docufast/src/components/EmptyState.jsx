import React from "react";
import { cn } from "@/lib/utils";
import { EmptyFolder } from "@/components/loaders/DocIllustrations";

// Empty list: an open folder with a sheet. The page's icon (e.g. Bell, Calendar) sits on the sheet.
export default function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-white px-6 py-10 text-center", className)}>
      <EmptyFolder size={104} icon={Icon} />
      <h3 className="mt-2 font-heading text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
