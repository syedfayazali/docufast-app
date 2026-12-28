import React from "react";
import { t, tf } from "@/lib/i18n";
import { NavLink } from "react-router-dom";
import { Home, LayoutGrid, ShoppingBag, FolderOpen, CalendarCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/services", label: "Services", icon: LayoutGrid },
  { to: "/book-appointment", label: "Bookings", icon: CalendarCheck, also: ["/my-appointments", "/appointment"] },
  { to: "/orders", label: "Orders", icon: ShoppingBag, also: ["/applications/", "/shipments/"] },
  // Profile is the round icon at the top right; this tab keeps the customer's papers.
  { to: "/documents", label: "Documents", icon: FolderOpen },
];

// Floating navy pill: the open tab stretches into a gold pill with its name; the others show icons.
export default function BottomNav() {
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] print:hidden">
      <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-1 rounded-full bg-navy p-1.5 shadow-[0_10px_30px_rgba(10,46,110,0.35)]">
        {items.map(({ to, label, icon: Icon, also }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={t(label)}
            className={({ isActive }) => {
              const on = isActive || (also || []).some((x) => path.startsWith(x));
              return cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition-all duration-300 ease-out",
                on ? "flex-[1.9] bg-gold px-3 text-navy" : "flex-1 text-white/70 hover:text-white"
              );
            }}
          >
            {({ isActive }) => {
              const on = isActive || (also || []).some((x) => path.startsWith(x));
              return (
                <>
                  <Icon className={cn("h-5 w-5 shrink-0", on && "stroke-[2.4]")} aria-hidden="true" />
                  {on && <span className="truncate">{t(label)}</span>}
                </>
              );
            }}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
