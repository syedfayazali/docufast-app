import React, { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { NavLink, useNavigate } from "react-router-dom";
import { Home, LayoutGrid, ShoppingBag, FolderOpen, CalendarCheck, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin, setCustomerView, viewingAsCustomer, markBottomNav } from "@/lib/adminMode";

const items = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/services", label: "Services", icon: LayoutGrid },
  { to: "/book-appointment", label: "Bookings", icon: CalendarCheck, also: ["/my-appointments", "/appointment"] },
  { to: "/orders", label: "Orders", icon: ShoppingBag, also: ["/applications/", "/shipments/"] },
  // Profile is the round icon at the top right; this tab keeps the customer's papers.
  { to: "/documents", label: "Documents", icon: FolderOpen },
];

// Floating navy pill: the open tab stretches into a gold pill with its name; the others show icons.
// A soft fade sits behind it so page text never shows through around the buttons. For an admin
// viewing as a customer, "Back to admin" sits just above the pill (not over the page), and an
// empty block at the end of the page gives the extra room so the last line stays clear of both.
export default function BottomNav() {
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  const { user } = useAuth();
  const navigate = useNavigate();
  const [asCustomer, setAsCustomer] = useState(viewingAsCustomer());
  useEffect(() => {
    markBottomNav(true);
    const f = () => setAsCustomer(viewingAsCustomer());
    window.addEventListener("df-admin-view", f);
    return () => { window.removeEventListener("df-admin-view", f); markBottomNav(false); };
  }, []);
  const admin = isAdmin(user) && asCustomer;
  return (
    <>
    {admin && <div aria-hidden="true" className="h-12 print:hidden" />}
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-background via-[hsl(var(--background)/0.85)] to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-6 print:hidden">
      {admin && (
        <button
          type="button"
          onClick={() => { setCustomerView(false); navigate("/admin-dashboard"); }}
          className="pointer-events-auto mx-auto mb-1.5 flex h-10 w-full max-w-md items-center justify-center gap-1.5 rounded-full border-[1.5px] border-gold bg-white text-[12.5px] font-bold text-navy shadow-[0_4px_12px_-6px_rgba(10,31,77,0.4)] dark:bg-card dark:text-white"
        >
          <Shield className="h-4 w-4 text-gold" aria-hidden="true" />Viewing as customer · Back to admin
        </button>
      )}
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
    </>
  );
}
