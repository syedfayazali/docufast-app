import React, { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Settings, Users, CreditCard, Calendar, Package, Truck, Eye, MoreHorizontal, Image as ImageIcon,
  Store, X, ChevronRight, MessageCircle,
} from "lucide-react";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import { setCustomerView } from "@/lib/adminMode";
import useBackClose from "@/lib/useBackClose";

const tabs = [
  { to: "/admin-dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/admin-orders", label: "Orders", icon: Package },
  { to: "/admin-shipments", label: "Delivery", icon: Truck },
  { to: "/admin-appointments", label: "Bookings", icon: Calendar },
];
export const MORE = [
  { to: "/admin-whatsapp", label: "WhatsApp & Instagram", note: "Service and print orders from the WhatsApp and Instagram bots", icon: MessageCircle, tile: "bg-emerald-50 text-emerald-700" },
  { to: "/admin-whatsapp-chats", label: "WhatsApp chats", note: "Read chats and reply from the bot number", icon: MessageCircle, tile: "bg-emerald-50 text-emerald-700" },
  { to: "/admin-payments", label: "Payments", note: "Verify UPI payments, refunds", icon: CreditCard, tile: "bg-emerald-50 text-emerald-700" },
  { to: "/admin-banners", label: "Banners", note: "Home screen promotions", icon: ImageIcon, tile: "bg-rose-50 text-rose-700" },
  { to: "/service-editor", label: "Services", note: "Prices, documents, categories", icon: Settings, tile: "bg-sky-50 text-sky-700" },
  { to: "/admin-users", label: "Users", note: "Customers and admins", icon: Users, tile: "bg-violet-50 text-violet-700" },
  { href: "https://print.docufastindia.com/owner.html", label: "Print owner page", note: "Shops, payouts, offers", icon: Store, tile: "bg-[#FFF4DC] text-[#9A5B00]" },
];

export function useViewAsCustomer() {
  const navigate = useNavigate();
  return () => { setCustomerView(true); navigate("/home"); };
}

export default function AdminLayout({ title, action, children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const viewAsCustomer = useViewAsCustomer();
  const [more, setMore] = useState(false);
  useBackClose(more, () => setMore(false));
  const moreActive = MORE.some((m) => m.to && pathname.startsWith(m.to));

  return (
    <div className="min-h-screen bg-secondary/40 pb-20 print:bg-white print:pb-0">
      <header className="sticky top-0 z-30 bg-navy text-white pt-[env(safe-area-inset-top)] print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4">
          <button type="button" onClick={() => navigate("/admin-dashboard")} className="flex min-w-0 items-center gap-2.5" aria-label="Admin home">
            <Logo variant="light" />
            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-navy">Admin</span>
          </button>
          <button
            type="button"
            onClick={viewAsCustomer}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
          >
            <Eye className="h-4 w-4" /> View as customer
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-4 print:p-0">
        {(title || action) && (
          <div className="mb-4 flex items-center justify-between gap-3">
            {title && <h1 className="font-heading text-xl font-extrabold text-navy">{title}</h1>}
            {action}
          </div>
        )}
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] print:hidden">
        <div className="mx-auto flex max-w-xl">
          {tabs.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cn("flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold", isActive ? "text-navy" : "text-muted-foreground")}>
              {({ isActive }) => (<><span className={cn("flex h-7 w-12 items-center justify-center rounded-full", isActive && "bg-gold/20")}><Icon className="h-5 w-5" strokeWidth={isActive ? 2.5 : 2} /></span>{label}</>)}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMore(true)} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold", moreActive ? "text-navy" : "text-muted-foreground")}>
            <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", moreActive && "bg-gold/20")}><MoreHorizontal className="h-5 w-5" /></span>More
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center" onClick={() => setMore(false)}>
          <div role="dialog" aria-modal="true" aria-label="More admin tools" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-[26px] bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5 sm:rounded-[26px]">
            <span className="mx-auto mb-2 block h-[5px] w-11 rounded-full bg-slate-200 sm:hidden" />
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-lg font-extrabold text-navy">More</h2>
              <button type="button" onClick={() => setMore(false)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8] text-navy"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-1">
              {MORE.map((m) => {
                const body = (
                  <>
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${m.tile}`}><m.icon className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-navy">{m.label}</span><span className="block text-xs text-muted-foreground">{m.note}</span></span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </>
                );
                return m.href
                  ? <a key={m.label} href={m.href} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-secondary">{body}</a>
                  : <button key={m.label} type="button" onClick={() => { setMore(false); navigate(m.to); }} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-secondary">{body}</button>;
              })}
              <button type="button" onClick={() => { setMore(false); viewAsCustomer(); }} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-navy text-sm font-bold text-white">
                <Eye className="h-4 w-4" /> View the app as a customer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
