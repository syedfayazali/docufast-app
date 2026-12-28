import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * DocuFast admin building blocks. Every admin page uses these, so cards, numbers, tabs, tables
 * and badges look and behave the same everywhere (app admin, and the print owner page copies the look).
 *
 *   <Card title="…" action={…}>…</Card>      white panel with an optional header row
 *   <StatGrid><Stat label value hint icon tone to /></StatGrid>
 *   <Tabs value onChange items={[[key,label,count]]} />
 *   <SearchBox value onChange placeholder />
 *   <Toolbar>…</Toolbar>                     row for tabs + search + filters
 *   <Table head={[…]}>…<Row>…</Row></Table>  computer table; use <List> cards on a phone
 *   <Badge tone>text</Badge>
 *   <ListRow to icon tone title sub right />  one tappable line inside a Card
 */

export const TONES = {
  navy: "bg-navy/5 text-navy",
  gold: "bg-[#FFF4DC] text-[#9A5B00]",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-red-50 text-red-700",
  orange: "bg-orange-50 text-orange-700",
  sky: "bg-sky-50 text-sky-700",
  violet: "bg-violet-50 text-violet-700",
  amber: "bg-amber-50 text-amber-700",
  slate: "bg-slate-100 text-slate-600",
  rose: "bg-rose-50 text-rose-700",
};

export function Card({ title, subtitle, action, children, className, bodyClassName, flush = false }) {
  return (
    <section className={cn("rounded-2xl border border-border bg-white shadow-card", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="truncate text-sm font-bold text-navy">{title}</h2>}
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn(!flush && "p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatGrid({ children, className }) {
  return <div className={cn("grid grid-cols-2 gap-3 md:grid-cols-4", className)}>{children}</div>;
}

export function Stat({ label, value, hint, icon: Icon, tone = "navy", to, loading }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        {Icon && <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONES[tone])}><Icon className="h-4 w-4" /></span>}
      </div>
      <p className="mt-1 font-heading text-2xl font-extrabold tabular-nums text-navy">{loading ? <span className="inline-block h-7 w-12 animate-pulse rounded bg-secondary" /> : value}</p>
      {hint && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</p>}
    </>
  );
  const cls = "block rounded-2xl border border-border bg-white p-4 shadow-card";
  return to ? <Link to={to} className={cn(cls, "transition hover:border-navy/30 hover:shadow-md")}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Tabs({ value, onChange, items, className }) {
  return (
    <div className={cn("flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border bg-white p-1 shadow-card", className)} role="tablist">
      {items.map(([key, label, count]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition", value === key ? "bg-navy text-white" : "text-muted-foreground hover:bg-secondary hover:text-navy")}>
          {label}
          {count != null && <span className={cn("rounded-full px-1.5 text-[10px] tabular-nums", value === key ? "bg-white/20" : "bg-secondary")}>{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = "Search", className }) {
  return (
    <label className={cn("flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 shadow-card", className)}>
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full bg-transparent text-sm outline-none" />
      {value && <button type="button" onClick={() => onChange("")} aria-label="Clear search"><X className="h-4 w-4 text-muted-foreground" /></button>}
    </label>
  );
}

export function Toolbar({ children, className }) {
  return <div className={cn("mb-4 flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export function Table({ head, children, className }) {
  return (
    <div className={cn("overflow-x-auto rounded-2xl border border-border bg-white shadow-card", className)}>
      <table className="w-full text-sm">
        <thead className="bg-secondary/60 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          <tr>{head.map((h, i) => <th key={i} className={cn("whitespace-nowrap px-4 py-2.5", typeof h === "object" && h?.right && "text-right")}>{typeof h === "object" ? h?.label : h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Row({ children, onClick, className }) {
  return <tr onClick={onClick} className={cn("border-t border-border", onClick && "cursor-pointer hover:bg-secondary/40", className)}>{children}</tr>;
}
export function Cell({ children, right, className }) {
  return <td className={cn("px-4 py-2.5 align-middle", right && "text-right tabular-nums", className)}>{children}</td>;
}

export function Badge({ tone = "slate", children, className }) {
  return <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold", TONES[tone], className)}>{children}</span>;
}

export function ListRow({ to, href, onClick, icon: Icon, tone = "navy", title, sub, right, first }) {
  const body = (
    <>
      {Icon && <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONES[tone])}><Icon className="h-5 w-5" /></span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-navy">{title}</span>
        {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
      {right}
      {(to || href || onClick) && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const cls = cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-secondary/40", !first && "border-t border-border");
  if (to) return <Link to={to} className={cls}>{body}</Link>;
  if (href) return <a href={href} target="_blank" rel="noopener" className={cls}>{body}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function Empty({ icon: Icon, title, text }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-white px-6 py-10 text-center">
      {Icon && <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-navy"><Icon className="h-6 w-6" /></span>}
      <p className="text-sm font-bold text-navy">{title}</p>
      {text && <p className="mt-1 max-w-sm text-xs text-muted-foreground">{text}</p>}
    </div>
  );
}
