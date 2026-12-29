import React, { useEffect, useRef, useState } from "react";
import { BadgeCheck, Lock, Eye, Download, Share2, Printer, MoreHorizontal, FileText, Image as ImageIcon, IdCard, CreditCard, Plane, Vote, Car, GraduationCap, Camera, Home, Receipt } from "lucide-react";
import { backend } from "@/api/backend";
import { DocSpinner } from "@/components/loaders";
import { cn } from "@/lib/utils";

const isImage = (d) => /^image\//.test(d.mime || "") || /\.(jpe?g|png)$/i.test(d.file_name || d.file_path);
const isPdf = (d) => d.mime === "application/pdf" || /\.pdf$/i.test(d.file_name || d.file_path);
const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const fmtSize = (n) => (!n ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// Each kind of paper gets its own card colour and icon, like cards in a wallet.
const KINDS = [
  [/aadhaar|aadhar|uid/i, "#0A2E6E", IdCard],
  [/\bpan\b/i, "#7A1F3D", CreditCard],
  [/passport(?!.*photo)/i, "#1F4E8C", Plane],
  [/voter|epic/i, "#4B3A8F", Vote],
  [/driving|licen[cs]e|\bdl\b/i, "#0F6155", Car],
  [/photo|selfie/i, "#9A5B00", Camera],
  [/memo|ssc|10th|degree|marks|education|study|certificate.*(school|college)/i, "#2F4A7A", GraduationCap],
  [/bill|electric|water|gas|passbook|bank|address|rent|lease/i, "#5A4632", Home],
  [/certificate|income|caste|birth|death|residence/i, "#1E5A6E", Receipt],
];
const kindOf = (d) => {
  if (d.source === "issued") return { color: "#0F5132", Icon: BadgeCheck };
  // The word that comes first in the name decides ("Proof of date of birth (… or PAN card)" is a birth proof).
  let k = null; let at = Infinity;
  for (const kind of KINDS) { const m = d.title.match(kind[0]); if (m && m.index < at) { at = m.index; k = kind; } }
  k = k || [null, "#3A4A66", isImage(d) ? ImageIcon : FileText];
  return { color: k[1], Icon: k[2] };
};

let pdfjs = null;
const loadPdfjs = async () => {
  if (pdfjs) return pdfjs;
  const [lib, worker] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return (pdfjs = lib);
};
const thumbs = new Map();
/** Forget document previews kept in memory (on sign-out). */
export const clearDocThumbs = () => thumbs.clear();
/** A small picture of the document (first page for a PDF), made once per session. */
function useThumb(doc, on) {
  const [src, setSrc] = useState(thumbs.get(doc.id) || null);
  useEffect(() => {
    if (!on || thumbs.has(doc.id)) { if (thumbs.has(doc.id)) setSrc(thumbs.get(doc.id)); return; }
    let dead = false;
    (async () => {
      try {
        let url;
        if (isImage(doc)) {
          url = (await backend.integrations.Core.CreateFileSignedUrl({ file_uri: doc.file_path, expires_in: 300 })).signed_url;
        } else if (isPdf(doc)) {
          const blob = await backend.integrations.Core.DownloadPrivateFile({ file_uri: doc.file_path });
          const lib = await loadPdfjs();
          let pdf;
          try { pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise; }
          catch (e) { if (e?.name === "PasswordException") { thumbs.set(doc.id, "locked"); if (!dead) setSrc("locked"); return; } throw e; }
          const page = await pdf.getPage(1);
          const v = page.getViewport({ scale: 240 / page.getViewport({ scale: 1 }).width });
          const c = document.createElement("canvas");
          c.width = v.width; c.height = v.height;
          await page.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
          url = c.toDataURL("image/jpeg", 0.8);
        }
        if (url) { thumbs.set(doc.id, url); if (!dead) setSrc(url); }
      } catch { /* no picture: the icon stays */ }
    })();
    return () => { dead = true; };
  }, [doc, on]);
  return src;
}

const STRIP = 64;      // part of a card that shows when it's behind another
const CARD = 232;      // full card height
const GAP = 14;        // space under the card at the top
const HOLD_MS = 420;   // hold this long to pick a card up
const ORDER_KEY = "df_doc_order";
const topOf = (k) => (k === 0 ? 0 : CARD + GAP + (k - 1) * STRIP);
const buzz = () => { try { navigator.vibrate?.(12); } catch { /* no vibration */ } };

// The order the person arranged, kept on this phone. New documents go on top.
const readOrder = () => { try { return JSON.parse(localStorage.getItem(ORDER_KEY) || "[]"); } catch { return []; } };
const saveOrder = (ids) => { try { localStorage.setItem(ORDER_KEY, JSON.stringify(ids)); } catch { /* private mode */ } };
function arrange(docs) {
  const saved = readOrder();
  const known = docs.filter((d) => saved.includes(d.id)).sort((a, b) => saved.indexOf(a.id) - saved.indexOf(b.id));
  return [...docs.filter((d) => !saved.includes(d.id)), ...known].map((d) => d.id);
}
/** Move a document to the front or the back of the wallet (from the More menu). */
export function moveInWallet(docs, id, where) {
  const ids = arrange(docs).filter((x) => x !== id);
  saveOrder(where === "front" ? [id, ...ids] : [...ids, id]);
}

/**
 * My Documents as a wallet: cards overlap so every name shows.
 * Tap a card: it comes to the top with its picture and buttons (tap the top card to view it).
 * Hold a card, then drag it up or down: it moves there, and the order is kept.
 */
export default function DocWallet({ docs, refs, busy, onView, onSave, onShare, onPrint, onMore, version = 0 }) {
  const [order, setOrder] = useState(() => arrange(docs));
  const [open, setOpen] = useState(null);
  const [drag, setDrag] = useState(null);          // only while a card is held: { id, dy }
  const g = useRef(null);                          // the touch in progress, kept out of re-renders
  const timer = useRef(null);
  const box = useRef(null);
  useEffect(() => { setOrder(arrange(docs)); }, [docs, version]);

  const byId = Object.fromEntries(docs.map((d) => [d.id, d]));
  const ids = order.filter((id) => byId[id]);
  const top = open && ids.includes(open) ? open : ids[0];
  const view = [top, ...ids.filter((id) => id !== top)];    // the open card on top, the rest in the saved order

  const target = (d) => {
    const y = topOf(view.indexOf(d.id)) + d.dy;
    let best = 0, bd = Infinity;
    view.forEach((_, k) => { const dd = Math.abs(topOf(k) - y); if (dd < bd) { bd = dd; best = k; } });
    return best;
  };
  const shown = (() => {
    if (!drag) return view;
    const rest = view.filter((id) => id !== drag.id);
    rest.splice(target(drag), 0, drag.id);
    return rest;
  })();

  // While a card is held, the page must not scroll under the finger.
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const stop = (e) => { if (g.current?.held) e.preventDefault(); };
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, []);

  const down = (e, id) => {
    if (e.button > 0 || e.target.closest("[data-act]")) return;     // the buttons on a card do their own thing
    g.current = { id, y0: e.clientY, x0: e.clientX, held: false, moved: false, pid: e.pointerId, el: e.currentTarget };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const t = g.current;
      if (!t || t.id !== id || t.moved) return;
      t.held = true; buzz();
      try { t.el.setPointerCapture(t.pid); } catch { /* fine */ }
      setDrag({ id, dy: 0 });
    }, HOLD_MS);
  };
  const move = (e) => {
    const t = g.current; if (!t) return;
    const dy = e.clientY - t.y0;
    if (!t.held) { if (Math.hypot(dy, e.clientX - t.x0) > 8) { t.moved = true; clearTimeout(timer.current); } return; }
    setDrag({ id: t.id, dy });
  };
  const up = () => {
    clearTimeout(timer.current);
    const t = g.current; g.current = null;
    if (!t || !t.held) return;
    g.lastHeld = Date.now();
    const next = shown;
    setDrag(null);
    // The saved order follows what the person sees, with the top card in its new place.
    setOrder(next); saveOrder(next); setOpen(next[0]);
  };
  const tap = (d) => {
    if (g.lastHeld && Date.now() - g.lastHeld < 400) return;      // the end of a hold is not a tap
    if (d.id === top) onView(d); else setOpen(d.id);
  };

  return (
    <div className="pb-2">
      {/* Only the top card shows in full; the last one shows just its name strip like the others. */}
      <div ref={box} className="relative" style={{ height: ids.length < 2 ? (ids.length ? CARD : 0) : topOf(ids.length - 1) + STRIP, overflowX: "visible", overflowY: "clip" }}>
        {docs.map((d) => {
          const k = shown.indexOf(d.id);
          const held = drag?.id === d.id;
          const y = held ? topOf(view.indexOf(d.id)) + drag.dy : topOf(k);
          return (
            <WalletCard key={d.id} doc={d} isOpen={d.id === top && !drag} held={held} y={y} z={held ? 99 : k + 1}
              issuedFor={d.source === "issued" ? refs[d.application_id] || "your order" : null}
              busy={busy} onTap={() => tap(d)}
              onPointerDown={(e) => down(e, d.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}
              onView={() => onView(d)} onSave={() => onSave(d)} onShare={() => onShare(d)} onPrint={() => onPrint(d)} onMore={() => onMore(d)} />
          );
        })}
      </div>
      {docs.length > 1 && <p className="mt-3 text-center text-[11px] text-muted-foreground">Tap a card to bring it up · hold a card and drag to move it</p>}
    </div>
  );
}

function WalletCard({ doc, isOpen, held, y, z, issuedFor, busy, onTap, onView, onSave, onShare, onPrint, onMore, ...touch }) {
  const { color, Icon } = kindOf(doc);
  const thumb = useThumb(doc, isOpen);
  return (
    <article {...touch}
      style={{ transform: `translateY(${y}px) scale(${held ? 1.03 : 1})`, zIndex: z, height: CARD, backgroundColor: color, touchAction: "pan-y",
        transition: held ? "none" : "transform 320ms cubic-bezier(.2,.8,.2,1), box-shadow 200ms",
        boxShadow: held ? "0 22px 40px rgba(10,46,110,0.35)" : "0 -6px 18px rgba(10,46,110,0.18)" }}
      className="absolute inset-x-0 top-0 select-none overflow-hidden rounded-[22px] text-white [-webkit-touch-callout:none]"
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-2 top-10 h-24 w-24 rounded-full bg-white/5" />
      <button type="button" onClick={onTap} aria-expanded={isOpen} aria-label={isOpen ? `View ${doc.title}` : `Show ${doc.title}`} className="relative block w-full text-left">
        <div className="flex items-center gap-3 px-4" style={{ height: STRIP }}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15"><Icon className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold">{doc.title}</span>
            <span className="block truncate text-[11px] text-white/70">{fmtDate(doc.created_at)}</span>
          </span>
          {!isOpen && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">{isPdf(doc) ? "PDF" : "Photo"}</span>}
        </div>
        <div className="flex gap-3 px-4" style={{ height: CARD - STRIP - 58 }}>
          <div className="min-w-0 flex-1 pt-1">
            <p className="text-[11px] text-white/75">{[isPdf(doc) ? "PDF" : "Photo", fmtSize(doc.size)].filter(Boolean).join(" · ")}</p>
            {issuedFor && <span className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-navy"><BadgeCheck className="h-3 w-3" />Issued by DocuFast · {issuedFor}</span>}
            <p className="mt-2 text-[11px] text-white/70">Tap to view and zoom</p>
          </div>
          <div className="relative h-[100px] w-[76px] shrink-0 overflow-hidden rounded-lg bg-white shadow-md">
            {thumb === "locked" ? <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-500"><Lock className="h-5 w-5" />Locked PDF</span>
              : thumb ? <img src={thumb} alt="" loading="lazy" decoding="async" className="pointer-events-none h-full w-full object-cover object-top" draggable={false} />
              : <span className="flex h-full w-full items-center justify-center text-slate-400">{isOpen ? <DocSpinner className="h-5 w-5" /> : <Icon className="h-6 w-6" />}</span>}
          </div>
        </div>
      </button>
      <div className="absolute inset-x-2 bottom-2 grid h-[50px] grid-cols-5 rounded-2xl bg-white text-navy">
        {[[Eye, "View", onView, "v"], [Download, "Save", onSave, "s"], [Share2, "Share", onShare, "h"], [Printer, "Print", onPrint, "p"], [MoreHorizontal, "More", onMore, "m"]].map(([I, l, fn, k]) => (
          <button key={l} type="button" data-act onClick={fn} tabIndex={isOpen ? 0 : -1} disabled={busy === `${k}${doc.id}`} className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold disabled:opacity-60">
            {busy === `${k}${doc.id}` ? <DocSpinner className="h-4 w-4" /> : <I className="h-4 w-4" />}{l}
          </button>
        ))}
      </div>
    </article>
  );
}
