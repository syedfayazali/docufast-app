import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, Plus, Check } from "lucide-react";
import { rupee } from "@/lib/biz";

// Drop-down with a search box at the top: click to see the whole list, type to narrow it.
function useOutside(ref, close) {
  useEffect(() => {
    const fn = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, [ref, close]);
}

function Dropdown({ label, placeholder, open, setOpen, query, setQuery, children, footer }) {
  const box = useRef(null);
  const input = useRef(null);
  useOutside(box, () => setOpen(false));
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-border bg-white px-3 text-left text-base font-medium">
        <span className={`min-w-0 truncate ${label ? "text-navy" : "text-muted-foreground"}`}>{label || placeholder}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-border bg-white shadow-xl">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" aria-label="Search"
              onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
              className="h-11 w-full bg-transparent text-base outline-none" />
          </div>
          <div className="max-h-72 overflow-y-auto py-1">{children}</div>
          {footer && <div className="border-t border-border p-1">{footer}</div>}
        </div>
      )}
    </div>
  );
}

const digits = (s) => String(s || "").replace(/\D/g, "");

/** Pick a customer by name or phone, or start a new one. */
export function CustomerPicker({ customers, value, onPick, onNew }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase(), d = digits(q);
    return customers.filter((c) => !s || c.name.toLowerCase().includes(s) || (d.length >= 3 && digits(c.phone).includes(d)) || (c.company || "").toLowerCase().includes(s)).slice(0, 80);
  }, [customers, q]);
  const pick = (c) => { onPick(c); setOpen(false); setQ(""); };
  return (
    <Dropdown open={open} setOpen={setOpen} query={q} setQuery={setQ}
      label={value ? `${value.name}${value.phone ? " · " + value.phone : ""}` : ""} placeholder="Choose a customer, or add a new one"
      footer={<button type="button" onClick={() => { onNew(q); setOpen(false); setQ(""); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-blue-700 hover:bg-secondary"><Plus className="h-4 w-4" /> New customer{q ? `: "${q}"` : ""}</button>}>
      {list.length === 0 ? <p className="px-3 py-3 text-sm text-muted-foreground">No customer matches.</p> : list.map((c) => (
        <button key={c.id} type="button" onClick={() => pick(c)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-secondary">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy/5 text-[11px] font-extrabold text-navy">{c.name.slice(0, 2).toUpperCase()}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-navy">{c.customer_type === "business" && c.company ? c.company : c.name}{c.customer_type === "business" && <span className="ml-1.5 rounded bg-[#FFF4DC] px-1 py-px text-[10px] font-extrabold text-[#9A5B00]">B2B</span>}</span><span className="block truncate text-xs text-muted-foreground">{[c.phone, c.company, c.city].filter(Boolean).join(" · ") || "No phone"}</span></span>
          {value?.id === c.id && <Check className="h-4 w-4 text-emerald-700" />}
        </button>
      ))}
    </Dropdown>
  );
}

/** Pick a service from the price list, grouped, with search. */
export function ServicePicker({ products, groups, onPick }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const order = (c) => { const i = groups.findIndex((g) => g[0] === c); return i < 0 ? 99 : i; };
    return products.filter((p) => !s || p.name.toLowerCase().includes(s)).sort((a, b) => order(a.category) - order(b.category) || a.name.localeCompare(b.name));
  }, [products, q, groups]);
  return (
    <Dropdown open={open} setOpen={setOpen} query={q} setQuery={setQ} label="" placeholder="Add a service from your price list…">
      {list.length === 0 ? <p className="px-3 py-3 text-sm text-muted-foreground">No service matches. Add it in Counter services.</p> : list.map((p, i) => {
        const fee = (p.application_fees || []).reduce((t, f) => t + Number(f.amount || 0), 0);
        const head = i === 0 || list[i - 1].category !== p.category;
        return (
          <React.Fragment key={p.id}>
            {head && <p className="bg-secondary/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider text-navy">{groups.find((g) => g[0] === p.category)?.[1] || "Other"}</p>}
            <button type="button" onClick={() => { onPick(p); setOpen(false); setQ(""); }} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-secondary">
              <span className="min-w-0 truncate text-sm font-semibold text-navy">{p.name}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums">{rupee(p.price)}{fee ? <span className="ml-1 text-[11px] font-semibold text-muted-foreground">incl. {rupee(fee)} fees</span> : null}</span>
            </button>
          </React.Fragment>
        );
      })}
    </Dropdown>
  );
}

/** The customer details form, the same fields as the old CRM. */
export const EMPTY_CUSTOMER = { customer_type: "individual", name: "", phone: "", email: "", company: "", address: "", city: "", state: "Telangana", gst_number: "", status: "active", notes: "" };
export function CustomerFields({ value, onChange, compact = false }) {
  const set = (k) => (e) => onChange({ ...value, [k]: k === "gst_number" ? e.target.value.toUpperCase() : e.target.value });
  const inp = "h-11 rounded-xl border border-border bg-white px-3 text-base";
  const F = ({ k, l, span, ...rest }) => (
    <label className={`flex flex-col gap-1 text-xs font-bold text-navy ${span ? "sm:col-span-2" : ""}`}>{l}<input className={inp} value={value[k] || ""} onChange={set(k)} {...rest} /></label>
  );
  const biz = value.customer_type === "business";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex gap-2 sm:col-span-2" role="radiogroup" aria-label="Customer type">
        {[["individual", "Individual"], ["business", "Business (B2B)"]].map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={(value.customer_type || "individual") === k} onClick={() => onChange({ ...value, customer_type: k })}
            className={`h-10 rounded-lg px-4 text-sm font-bold ${(value.customer_type || "individual") === k ? "border-2 border-navy bg-[#FFF6DE] text-navy" : "border border-border bg-white text-navy"}`}>{l}</button>
        ))}
      </div>
      {biz && F({ k: "company", l: "Company / Business name *", span: true, placeholder: "Sri Sai Tutorials Pvt Ltd" })}
      {biz && F({ k: "gst_number", l: "GSTIN", placeholder: "36ABCDE1234F1Z5" })}
      {biz && (
        <label className="flex flex-col gap-1 text-xs font-bold text-navy">Payment terms
          <select className={inp} value={value.payment_terms || "Due on receipt"} onChange={set("payment_terms")}>{["Due on receipt", "Net 7 days", "Net 15 days", "Net 30 days"].map((t) => <option key={t}>{t}</option>)}</select>
        </label>
      )}
      {F({ k: "name", l: biz ? "Contact person *" : "Name *", required: true })}
      {F({ k: "phone", l: "Phone *", inputMode: "tel", placeholder: "98480 12345" })}
      {F({ k: "address", l: "Address", span: true, placeholder: "House no., street, area" })}
      {F({ k: "city", l: "City / Town", placeholder: "Mahabubnagar" })}
      {F({ k: "state", l: "State" })}
      {!compact && F({ k: "email", l: "Email", type: "email" })}
      {!biz && F({ k: "gst_number", l: "GST number (if any)" })}
      {!compact && (
        <label className="flex flex-col gap-1 text-xs font-bold text-navy">Status
          <select className={inp} value={value.status || "active"} onChange={set("status")}><option value="active">Active</option><option value="inactive">Inactive</option></select>
        </label>
      )}
      {!compact && F({ k: "notes", l: "Notes", span: true })}
    </div>
  );
}
