import React, { useEffect, useState } from "react";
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

/**
 * My Documents as a wallet: cards overlap so every name shows; tap one and it slides forward
 * with its picture and buttons. The first card starts open.
 */
export default function DocWallet({ docs, refs, busy, onView, onSave, onShare, onPrint, onMore }) {
  const [open, setOpen] = useState(docs[0]?.id);
  useEffect(() => { if (!docs.some((d) => d.id === open)) setOpen(docs[0]?.id); }, [docs, open]);
  const openIdx = docs.findIndex((d) => d.id === open);

  return (
    <div className="pb-2">
      {docs.map((d, i) => {
        const isOpen = d.id === open;
        // A card overlaps the one above it, except right after the open card (so that one shows in full).
        const mt = i === 0 ? 0 : i === openIdx + 1 ? 14 : -(CARD - STRIP);
        return (
          <WalletCard key={d.id} doc={d} isOpen={isOpen} z={i} mt={mt} issuedFor={d.source === "issued" ? refs[d.application_id] || "your order" : null}
            busy={busy} onTap={() => (isOpen ? onView(d) : setOpen(d.id))}
            onView={() => onView(d)} onSave={() => onSave(d)} onShare={() => onShare(d)} onPrint={() => onPrint(d)} onMore={() => onMore(d)} />
        );
      })}
      {docs.length > 1 && <p className="mt-3 text-center text-[11px] text-muted-foreground">Tap a card to bring it forward · tap the open card to view it</p>}
    </div>
  );
}

function WalletCard({ doc, isOpen, z, mt, issuedFor, busy, onTap, onView, onSave, onShare, onPrint, onMore }) {
  const { color, Icon } = kindOf(doc);
  const thumb = useThumb(doc, isOpen);
  return (
    <article
      style={{ marginTop: mt, zIndex: z + 1, height: CARD, backgroundColor: color }}
      className={cn("relative overflow-hidden rounded-[22px] text-white shadow-[0_-6px_18px_rgba(10,46,110,0.18)] transition-[margin] duration-300 ease-out")}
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
              : thumb ? <img src={thumb} alt="" className="h-full w-full object-cover object-top" draggable={false} />
              : <span className="flex h-full w-full items-center justify-center text-slate-400">{isOpen ? <DocSpinner className="h-5 w-5" /> : <Icon className="h-6 w-6" />}</span>}
          </div>
        </div>
      </button>
      <div className="absolute inset-x-2 bottom-2 grid h-[50px] grid-cols-5 rounded-2xl bg-white text-navy">
        {[[Eye, "View", onView, "v"], [Download, "Save", onSave, "s"], [Share2, "Share", onShare, "h"], [Printer, "Print", onPrint, "p"], [MoreHorizontal, "More", onMore, "m"]].map(([I, l, fn, k]) => (
          <button key={l} type="button" onClick={fn} tabIndex={isOpen ? 0 : -1} disabled={busy === `${k}${doc.id}`} className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold disabled:opacity-60">
            {busy === `${k}${doc.id}` ? <DocSpinner className="h-4 w-4" /> : <I className="h-4 w-4" />}{l}
          </button>
        ))}
      </div>
    </article>
  );
}
