import React, { useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import useBackClose from "@/lib/useBackClose";

/**
 * A styled replacement for <select> (the phone's plain picker looks out of place).
 * Looks like a field; tapping it opens a bottom sheet with groups, a tick on the
 * chosen one, and search when the list is long. Phone back closes it.
 *   options: [{ value, label, sub?, group? }]
 */
export default function PickerSheet({ value, onChange, options, placeholder = "Choose", title, disabled, error, id }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const close = () => { setOpen(false); setQ(""); };
  useBackClose(open, close);
  const chosen = options.find((o) => String(o.value) === String(value));
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => `${o.label} ${o.sub || ""} ${o.group || ""}`.toLowerCase().includes(s)) : options;
  }, [options, q]);
  const groups = [];
  shown.forEach((o) => {
    const g = o.group || "";
    const last = groups[groups.length - 1];
    if (last && last.name === g) last.items.push(o); else groups.push({ name: g, items: [o] });
  });

  return (
    <>
      <button
        type="button" id={id} disabled={disabled} onClick={() => setOpen(true)}
        className={`flex h-12 w-full items-center gap-2 rounded-xl border bg-white px-3.5 text-left text-[15px] outline-none focus:border-gold disabled:bg-secondary/60 disabled:text-muted-foreground ${error ? "border-red-400" : "border-input"}`}
      >
        <span className={`min-w-0 flex-1 truncate ${chosen ? "font-semibold text-navy" : "text-muted-foreground"}`}>{chosen ? chosen.label : placeholder}</span>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/55 sm:items-center" onClick={close}>
          <div role="dialog" aria-modal="true" aria-label={title || placeholder} onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-md flex-col rounded-t-[26px] bg-white pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-[26px]">
            <span className="mx-auto mb-2 block h-[5px] w-11 shrink-0 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex shrink-0 items-center justify-between px-5 pb-2">
              <h2 className="text-[17px] font-extrabold text-navy">{title || placeholder}</h2>
              <button type="button" onClick={close} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-navy"><X className="h-4 w-4" /></button>
            </div>
            {options.length > 8 && (
              <label className="mx-4 mb-2 flex shrink-0 items-center gap-2 rounded-xl bg-secondary px-3 py-2.5">
                <Search className="h-4 w-4 text-muted-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-full bg-transparent text-[15px] outline-none" />
              </label>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-3">
              {groups.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches “{q}”.</p>}
              {groups.map((g) => (
                <div key={g.name || "_"}>
                  {g.name && <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{g.name}</p>}
                  {g.items.map((o) => {
                    const on = String(o.value) === String(value);
                    return (
                      <button key={String(o.value)} type="button" onClick={() => { onChange(o.value); close(); }}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${on ? "bg-gold/15" : "hover:bg-secondary"}`}>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[14.5px] leading-snug ${on ? "font-extrabold text-navy" : "font-semibold text-foreground"}`}>{o.label}</span>
                          {o.sub && <span className="block truncate text-[11.5px] text-muted-foreground">{o.sub}</span>}
                        </span>
                        {on && <Check className="h-5 w-5 shrink-0 text-[#9A5B00]" strokeWidth={2.6} />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
