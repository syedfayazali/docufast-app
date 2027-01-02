import React, { useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ScanLine, Mail, Bike, Megaphone, LayoutDashboard, Settings, Users, CreditCard, Calendar, Package, Truck, Eye, MoreHorizontal, Image as ImageIcon, Store, X, ChevronRight, MessageCircle, MessagesSquare, Inbox, ExternalLink, BellRing, Sparkles, ShieldCheck, ChevronDown, FileText, Wallet, TrendingUp, ClipboardList, BarChart3, CalendarDays } from "lucide-react";
import { useStaffAccess } from "@/lib/staffAccess";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import { setCustomerView } from "@/lib/adminMode";
import useBackClose from "@/lib/useBackClose";

// One list of every admin page, in groups. The sidebar (computer), the bottom tabs and the
// More sheet (phone) and the dashboard's Tools grid are all built from it, so they never disagree.
export const NAV = [
  { group: "Today", items: [
    { to: "/admin-dashboard", label: "Home", note: "What needs you today", icon: LayoutDashboard, tab: true, tile: "bg-navy/5 text-navy", section: "today" },
  ] },
  { group: "Support", items: [
    { to: "/admin-whatsapp-chats", label: "WhatsApp chats", note: "Read chats and reply from the bot number", icon: MessagesSquare, tile: "bg-emerald-50 text-emerald-700", section: "support" },
    { to: "/admin-enquiries", label: "Enquiries", note: "Call-back requests from the website", icon: Inbox, tile: "bg-amber-50 text-amber-700", section: "support" },
  ] },
  { group: "Orders", items: [
    { to: "/admin-orders", label: "Orders", note: "Service applications from the app", icon: Package, tab: true, tile: "bg-[#FFF4DC] text-[#9A5B00]", section: "orders" },
    { to: "/admin-whatsapp", label: "WhatsApp & Instagram", note: "Service and print orders from the bots", icon: MessageCircle, tile: "bg-emerald-50 text-emerald-700", section: "orders" },
    { to: "/admin-shipments", label: "Delivery", note: "Parcels to send and track", icon: Truck, tile: "bg-sky-50 text-sky-700", section: "orders" },
    { to: "/admin-scan", label: "Scan parcels", note: "In-scan, out-scan, delivered: tracking updates", icon: ScanLine, tile: "bg-sky-50 text-sky-700", section: "crm" },
    { to: "/admin-deliveries", label: "Delivery register", note: "Doorstep bills: pick a rider, print, hand over", icon: ClipboardList, tile: "bg-sky-50 text-sky-700", section: "crm" },
    { to: "/admin-deliveries?tab=riders", label: "Delivery riders", note: "Riders' names, mobiles and vehicle numbers", icon: Bike, tile: "bg-sky-50 text-sky-700", section: "crm" },
    { to: "/admin-parcels", label: "Courier parcels", note: "India Post and courier parcels from the counter", icon: Truck, tile: "bg-sky-50 text-sky-700", section: "orders" },
    { to: "/admin-appointments", label: "Bookings", note: "Office visits and call backs", icon: Calendar, tab: true, tile: "bg-violet-50 text-violet-700", section: "orders" },
  ] },
  { group: "Customers", items: [
    { to: "/admin-customers", label: "Counter customers", note: "Everyone billed at the counter (old CRM + new)", icon: Users, tile: "bg-violet-50 text-violet-700", section: "crm" },
    { to: "/admin-users", label: "App users", note: "People with a DocuFast app account", icon: Users, tile: "bg-violet-50 text-violet-700", section: "customers" },
  ] },
  { group: "Print network", items: [
    { to: "/admin-print", label: "Print network", note: "Shops, print orders, scans, payouts", icon: Store, tile: "bg-[#FFF4DC] text-[#9A5B00]", section: "network" },
  ] },
  { group: "Money", items: [
    { to: "/admin-counter", label: "Counter dashboard", note: "Pick a day: bills, revenue, expenses, profit", icon: CalendarDays, tile: "bg-navy/5 text-navy", section: "money" },
    { to: "/admin-print-templates", label: "Envelopes, labels, letterhead", note: "Print envelopes, packet labels and letters", icon: Mail, tile: "bg-[#FFF4DC] text-[#9A5B00]", section: "crm" },
    { to: "/admin-bills", label: "Bills and quotations", note: "Counter bills, DF- numbering, WhatsApp PDF", icon: FileText, tab: true, tile: "bg-[#FFF4DC] text-[#9A5B00]", section: "crm" },
    { to: "/admin-payments", label: "App payments", note: "Verify UPI payments, refunds", icon: CreditCard, tile: "bg-emerald-50 text-emerald-700", section: "money" },
    { to: "/admin-expenses", label: "Expenses", note: "Rent, bills, supplies", icon: Wallet, tile: "bg-rose-50 text-rose-700", section: "money" },
    { to: "/admin-profit", label: "Profit", note: "Each bill's profit after fees and costs, month by month", icon: TrendingUp, tile: "bg-emerald-50 text-emerald-700", section: "money" },
    { to: "/admin-reports", label: "Reports", note: "Weekly and monthly: services, payments, customers", icon: BarChart3, tile: "bg-sky-50 text-sky-700", section: "money" },
  ] },
  { group: "Marketing", items: [
    { to: "/admin-notifications", label: "Notifications", note: "Send a message to customers' phones", icon: BellRing, tile: "bg-rose-50 text-rose-700", section: "marketing" },
    { to: "/admin-banners", label: "Banners", note: "Home screen promotions", icon: ImageIcon, tile: "bg-rose-50 text-rose-700", section: "marketing" },
    { to: "/admin-home-looks", label: "Home looks", note: "Festival dates and Home screen effects", icon: Sparkles, tile: "bg-[#FFF4DC] text-[#9A5B00]", section: "marketing" },
    { to: "/admin-updates", label: "Updates", note: "Jobs, scholarships, exams and schemes", icon: Megaphone, tile: "bg-[#FFF4DC] text-[#9A5B00]", section: "marketing" },
  ] },
  { group: "Team", items: [
    { to: "/admin-team", label: "Team and security", note: "People, roles, approvals, two-step sign-in", icon: ShieldCheck, tile: "bg-navy/5 text-navy", section: "team" },
  ] },
  { group: "Setup", items: [
    { to: "/admin-counter-services", label: "Counter services", note: "Counter price list, government fees, bill details", icon: ClipboardList, tile: "bg-sky-50 text-sky-700", section: "crm" },
    { to: "/service-editor", label: "Services & prices", note: "One list for app, website, WhatsApp and Instagram", icon: Settings, tile: "bg-sky-50 text-sky-700", section: "setup" },
  ] },
];

/** The menu this person may see: groups with only the pages their role allows. */
export function navFor(can) {
  return NAV.map((g) => ({ ...g, items: g.items.filter((m) => can(m.section || "today", "see")) })).filter((g) => g.items.length);
}
const ALL = NAV.flatMap((g) => g.items);
const TABS = ALL.filter((i) => i.tab);
/** Everything that isn't a bottom tab (used by the More sheet and the dashboard's Tools). */
export const MORE = ALL.filter((i) => !i.tab);

export function useViewAsCustomer() {
  const navigate = useNavigate();
  return () => { setCustomerView(true); navigate("/home"); };
}

// A menu item is "on" for its page. Items with ?query (e.g. a tab) are on only for that tab, and then
// the plain item for the same page is not.
let SEARCH = "";
const isOn = (pathname, to) => {
  if (!to) return false;
  const [p, q] = to.split("?");
  if (q) return pathname === p && SEARCH.includes(q);
  const tabbed = NAV.some((g) => g.items.some((m) => m.to && m.to.startsWith(p + "?") && SEARCH.includes(m.to.split("?")[1])));
  return !(tabbed && pathname === p) && (pathname === p || pathname.startsWith(p + "/"));
};

/**
 * Every admin page uses this frame: sidebar on a computer, top bar + bottom tabs on a phone,
 * and the same page heading (title, one line of help, and the page's main button).
 */
// Each admin page mounts its own layout, so the sidebar is rebuilt on every click.
// Keep where it was scrolled (this tab only) and put it back before the browser paints.
// The menu can fill in a moment later (staff access loads), so restore again when it grows,
// and only save scrolls the user made after the restore.
let navScroll = (() => { try { return Number(sessionStorage.getItem("df_admin_nav_scroll")) || 0; } catch { return 0; } })();
function useKeptScroll(ref, itemCount) {
  const ready = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !itemCount) return;
    ready.current = false;
    el.scrollTop = navScroll;
    const active = el.querySelector('[aria-current="page"]');
    if (active) {
      const a = active.getBoundingClientRect(), b = el.getBoundingClientRect();
      if (a.top < b.top || a.bottom > b.bottom) active.scrollIntoView({ block: "nearest" });
    }
    requestAnimationFrame(() => { ready.current = true; });
  }, [ref, itemCount]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const save = () => {
      if (!ready.current) return;
      navScroll = el.scrollTop;
      try { sessionStorage.setItem("df_admin_nav_scroll", String(navScroll)); } catch { /* private mode */ }
    };
    el.addEventListener("scroll", save, { passive: true });
    return () => el.removeEventListener("scroll", save);
  }, [ref]);
}

export default function AdminLayout({ title, subtitle, action, children, wide = false }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  SEARCH = search;
  const viewAsCustomer = useViewAsCustomer();
  const [more, setMore] = useState(false);
  const navRef = useRef(null);
  useBackClose(more, () => setMore(false));
  const { can, access } = useStaffAccess();
  const nav = navFor(can);
  const mine = nav.flatMap((g) => g.items);
  const tabs = mine.filter((i) => i.tab);
  useKeptScroll(navRef, mine.length);
  const moreActive = mine.some((m) => !m.tab && isOn(pathname, m.to));
  // Every group starts open so nothing looks missing. Tap a group's name to fold it; folded groups are remembered.
  const [closedGroups, setClosedGroups] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem("df_admin_closed_groups") || "[]")); } catch { return new Set(); } });
  const openGroups = { has: (g) => !closedGroups.has(g) || nav.some((x) => x.group === g && x.items.some((m) => isOn(pathname, m.to))) };
  const toggle = (name) => setClosedGroups((s) => { const n = new Set(s); n.has(name) ? n.delete(name) : n.add(name); try { localStorage.setItem("df_admin_closed_groups", JSON.stringify([...n])); } catch { /* private mode */ } return n; });

  return (
    <div className="min-h-screen bg-secondary/40 pb-20 lg:pb-0 lg:pl-64 print:bg-white print:pb-0 print:pl-0">
      {/* Computer: sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/10 bg-navy text-white lg:flex print:hidden">
        <button type="button" onClick={() => navigate("/admin-dashboard")} className="flex h-16 items-center gap-2.5 px-5" aria-label="Admin home">
          <Logo variant="light" />
          <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-navy">Admin</span>
        </button>
        <nav ref={navRef} className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Admin">
          {nav.map((g) => {
            const open = openGroups.has(g.group) || nav.length <= 3;
            return (
              <div key={g.group} className="mt-3 first:mt-1">
                <button type="button" onClick={() => toggle(g.group)} aria-expanded={open} className="flex w-full items-center justify-between px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/50 hover:text-white/80">
                  <span>{g.group}</span>
                  {open ? <ChevronDown className="h-3.5 w-3.5" /> : <span className="normal-case tracking-normal font-semibold">{g.items.length} ›</span>}
                </button>
                {open && g.items.map((m) => m.href ? (
                  <a key={m.label} href={m.href} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white">
                    <m.icon className="h-4 w-4" /><span className="flex-1">{m.label}</span><ExternalLink className="h-3.5 w-3.5 opacity-60" />
                  </a>
                ) : (
                  <NavLink key={m.to} to={m.to} className={() => cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold", isOn(pathname, m.to) ? "bg-gold text-navy" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                    <m.icon className="h-4 w-4" />{m.label}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          {access && <p className="mb-2 px-1 text-xs text-white/60">Signed in as <span className="font-bold text-white">{access.name}</span></p>}
          <button type="button" onClick={viewAsCustomer} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-sm font-semibold hover:bg-white/20">
            <Eye className="h-4 w-4" /> View as customer
          </button>
        </div>
      </aside>

      {/* Phone: top bar */}
      <header className="sticky top-0 z-30 bg-navy text-white pt-[env(safe-area-inset-top)] lg:hidden print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4">
          <button type="button" onClick={() => navigate("/admin-dashboard")} className="flex min-w-0 items-center gap-2.5" aria-label="Admin home">
            <Logo variant="light" />
            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-navy">Admin</span>
          </button>
          <button type="button" onClick={viewAsCustomer} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20">
            <Eye className="h-4 w-4" /> View as customer
          </button>
        </div>
      </header>

      <main className={cn("mx-auto min-w-0 overflow-x-clip px-4 py-4 lg:px-8 lg:py-6 print:p-0", wide ? "max-w-7xl" : "max-w-5xl")}>
        {(title || action) && (
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 lg:mb-6">
            <div className="min-w-0">
              {title && <h1 className="font-heading text-xl font-extrabold text-navy lg:text-2xl">{title}</h1>}
              {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {action}
          </div>
        )}
        {children}
      </main>

      {/* Phone: bottom tabs */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        <div className="mx-auto flex max-w-xl">
          {tabs.map(({ to, label, icon: Icon }) => {
            const on = isOn(pathname, to);
            return (
              <NavLink key={to} to={to} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold", on ? "text-navy" : "text-muted-foreground")}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", on && "bg-gold/20")}><Icon className="h-5 w-5" strokeWidth={on ? 2.5 : 2} /></span>{label}
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setMore(true)} className={cn("flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold", moreActive ? "text-navy" : "text-muted-foreground")}>
            <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", moreActive && "bg-gold/20")}><MoreHorizontal className="h-5 w-5" /></span>More
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center lg:hidden" onClick={() => setMore(false)}>
          <div role="dialog" aria-modal="true" aria-label="More admin tools" onClick={(e) => e.stopPropagation()} className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[26px] bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2.5 sm:rounded-[26px]">
            <span className="mx-auto mb-2 block h-[5px] w-11 rounded-full bg-slate-200 sm:hidden" />
            <div className="mb-1 flex items-center justify-between px-1">
              <h2 className="text-lg font-extrabold text-navy">More</h2>
              <button type="button" onClick={() => setMore(false)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8] text-navy"><X className="h-4 w-4" /></button>
            </div>
            {nav.map((g) => {
              const items = g.items.filter((m) => !m.tab);
              if (!items.length) return null;
              return (
                <div key={g.group} className="mt-2">
                  <p className="px-2 pb-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{g.group}</p>
                  {items.map((m) => {
                    const body = (
                      <>
                        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${m.tile}`}><m.icon className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-navy">{m.label}</span><span className="block text-xs text-muted-foreground">{m.note}</span></span>
                        {m.href ? <ExternalLink className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                      </>
                    );
                    return m.href
                      ? <a key={m.label} href={m.href} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-secondary">{body}</a>
                      : <button key={m.label} type="button" onClick={() => { setMore(false); navigate(m.to); }} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-secondary">{body}</button>;
                  })}
                </div>
              );
            })}
            <button type="button" onClick={() => { setMore(false); viewAsCustomer(); }} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-navy text-sm font-bold text-white">
              <Eye className="h-4 w-4" /> View the app as a customer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
