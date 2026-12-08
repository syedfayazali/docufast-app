import React, { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import useBackClose from "@/lib/useBackClose";
import { AlertTriangle, Trash2, Info, CheckCircle2, HelpCircle } from "lucide-react";

// DocuFast dialogs, same look as the print site's dialog.js:
//   if (!(await dfConfirm("Cancel this appointment?", { ok: "Cancel appointment", cancel: "Keep it", danger: true }))) return;
//   await dfAlert("Could not send your request.");
const ICONS = { danger: Trash2, warn: AlertTriangle, info: Info, ok: CheckCircle2, ask: HelpCircle };
const TILE = {
  danger: "bg-red-50 text-red-700", warn: "bg-[#FFF4DC] text-[#9A5B00]", info: "bg-[#EEF2FB] text-navy",
  ok: "bg-emerald-50 text-emerald-700", ask: "bg-[#EEF2FB] text-navy",
};

function Dialog({ kind, title, body, o, done }) {
  const yes = useRef(null);
  const tone = o.danger ? "danger" : o.tone || (kind === "alert" ? (/could not|failed|error/i.test(title + body) ? "danger" : "info") : "ask");
  const Icon = ICONS[tone];
  const cancel = () => done(kind === "alert" ? undefined : false);
  useBackClose(true, cancel);
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) yes.current?.focus();   // no focus ring on phones
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); cancel(); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="fixed inset-0 z-[2147483000] flex items-end justify-center bg-slate-900/55 p-4 sm:items-center" onClick={(e) => e.target === e.currentTarget && cancel()}>
      <div role={kind === "alert" ? "alertdialog" : "dialog"} aria-modal="true" aria-label={title} className="w-full max-w-[420px] rounded-[22px] bg-white px-5 pb-4 pt-[22px] text-navy shadow-2xl">
        <span className={`mb-3 flex h-11 w-11 items-center justify-center rounded-[14px] ${TILE[tone]}`}><Icon className="h-[22px] w-[22px]" /></span>
        {title && <h2 className="text-lg font-extrabold leading-snug">{title}</h2>}
        {body && <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-600">{body}</p>}
        <div className="mt-5 flex gap-2.5">
          {kind !== "alert" && (
            <button type="button" onClick={cancel} className="h-12 flex-1 rounded-[14px] bg-[#F1F3F8] text-[15px] font-bold text-navy focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-gold">
              {o.cancel || "Cancel"}
            </button>
          )}
          <button ref={yes} type="button" onClick={() => done(kind === "alert" ? undefined : true)} className={`h-12 flex-1 rounded-[14px] text-[15px] font-bold text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-gold ${o.danger ? "bg-red-700" : "bg-navy"}`}>
            {o.ok || (kind === "alert" ? "OK" : "Yes")}
          </button>
        </div>
      </div>
    </div>
  );
}

let queue = Promise.resolve();
function show(kind, msg, o = {}) {
  const text = String(msg ?? "");
  const nl = text.indexOf("\n");
  const [title, body] = o.title ? [o.title, text] : nl < 0 ? [text, ""] : [text.slice(0, nl), text.slice(nl + 1).replace(/^\n+/, "")];
  const run = () => new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const prev = document.activeElement;
    const done = (v) => { root.unmount(); host.remove(); try { prev?.focus?.(); } catch { /* gone */ } resolve(v); };
    root.render(<Dialog kind={kind} title={title} body={body} o={o} done={done} />);
  });
  const p = queue.then(run);
  queue = p.catch(() => {});
  return p;
}
export const dfConfirm = (msg, o) => show("confirm", msg, o);
export const dfAlert = (msg, o) => show("alert", msg, o);
