import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize, Download, Share2, Printer } from "lucide-react";
import { backend } from "@/api/backend";
import { DocSpinner } from "@/components/loaders";
import useBackClose from "@/lib/useBackClose";

const isPdf = (d) => d.mime === "application/pdf" || /\.pdf$/i.test(d.file_name || d.file_path);
const MAX_SCALE = 5;

let pdfjs = null;
async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  const [lib, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  pdfjs = lib;
  return lib;
}

/**
 * Full-screen document viewer inside the app (works in the Android app too, where the browser's own
 * viewer can't zoom). Pinch or double-tap to zoom, drag to move, swipe sideways for the next document.
 */
export default function DocViewer({ docs, start = 0, onClose, onSave, onShare, onPrint }) {
  const [i, setI] = useState(start);
  const doc = docs[i];
  useBackClose(true, onClose);
  const go = useCallback((d) => setI((x) => Math.min(docs.length - 1, Math.max(0, x + d))), [docs.length]);
  useEffect(() => {
    const k = (e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [go, onClose]);
  if (!doc) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#0B1220] text-white" role="dialog" aria-modal="true" aria-label={doc.title}>
      <div className="flex items-center gap-2 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-bold">{doc.title}</p>
          {docs.length > 1 && <p className="text-[11px] text-white/60">{i + 1} of {docs.length}</p>}
        </div>
        <span className="w-10" />
      </div>

      <Stage key={doc.id} doc={doc} onSwipe={go} />

      <div className="flex items-center justify-around px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 text-[11px] font-semibold">
        <button type="button" disabled={i === 0} onClick={() => go(-1)} aria-label="Previous document" className="flex flex-col items-center gap-1 disabled:opacity-30"><ChevronLeft className="h-5 w-5" />Back</button>
        <button type="button" onClick={() => onSave(doc)} className="flex flex-col items-center gap-1"><Download className="h-5 w-5" />Save</button>
        <button type="button" onClick={() => onShare(doc)} className="flex flex-col items-center gap-1"><Share2 className="h-5 w-5" />Share</button>
        <button type="button" onClick={() => onPrint(doc)} className="flex flex-col items-center gap-1"><Printer className="h-5 w-5" />Print</button>
        <button type="button" disabled={i === docs.length - 1} onClick={() => go(1)} aria-label="Next document" className="flex flex-col items-center gap-1 disabled:opacity-30"><ChevronRight className="h-5 w-5" />Next</button>
      </div>
    </div>
  );
}

/** One document, fitted to the screen, with its own zoom. */
function Stage({ doc, onSwipe }) {
  const box = useRef(null);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const [content, setContent] = useState(null); // { kind:'img', src, w, h } | { kind:'pdf', pages:[{url,w,h}] }
  const [err, setErr] = useState("");
  const [needPw, setNeedPw] = useState(false); // locked PDF: false | "ask" | "wrong"
  const [pw, setPw] = useState("");
  const [tryPw, setTryPw] = useState(null);

  useLayoutEffect(() => {
    const el = box.current;
    const measure = () => { setVw(el.clientWidth); setVh(el.clientHeight); };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let dead = false;
    const urls = [];
    (async () => {
      try {
        const blob = await backend.integrations.Core.DownloadPrivateFile({ file_uri: doc.file_path });
        if (isPdf(doc)) {
          const lib = await loadPdfjs();
          let pdf;
          try {
            pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), ...(tryPw ? { password: tryPw } : {}) }).promise;
          } catch (e) {
            // Password-protected PDF (Aadhaar e-PDFs are): ask the customer for it. It stays on this phone.
            if (e?.name === "PasswordException") { if (!dead) setNeedPw(tryPw ? "wrong" : "ask"); return; }
            throw e;
          }
          if (!dead) setNeedPw(false);
          const pages = [];
          const n = Math.min(pdf.numPages, 30);
          for (let p = 1; p <= n && !dead; p++) {
            const page = await pdf.getPage(p);
            const base = page.getViewport({ scale: 1 });
            // Drawn for this screen's real pixels (sharp phone screens have 2-3 per point), with room to
            // zoom 2.5x, capped at 3200 px wide so a long PDF doesn't run the phone out of memory.
            const dpr = Math.min(window.devicePixelRatio || 1, 3);
            const target = Math.min(3200, Math.round(Math.min(window.innerWidth, 900) * dpr * 2.5));
            const v = page.getViewport({ scale: target / base.width });
            const c = document.createElement("canvas");
            c.width = Math.round(v.width); c.height = Math.round(v.height);
            await page.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
            // PNG keeps small text crisp (JPEG smudges it).
            const b = await new Promise((r) => c.toBlob(r, "image/png"));
            c.width = 0; c.height = 0;
            const url = URL.createObjectURL(b); urls.push(url);
            pages.push({ url, w: v.width, h: v.height });
            if (!dead) setContent({ kind: "pdf", pages: [...pages] });
          }
        } else {
          const url = URL.createObjectURL(blob); urls.push(url);
          const img = new Image();
          img.onload = () => !dead && setContent({ kind: "img", src: url, w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => !dead && setErr("This file can't be shown here. Use Save to open it.");
          img.src = url;
        }
      } catch {
        if (!dead) setErr("Couldn't open this document. Check your internet and try again.");
      }
    })();
    return () => { dead = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [doc, tryPw]);

  // The content is laid out at the file's own resolution (1 file pixel = 1 screen pixel) and scaled
  // down to fit. Zooming then shows the file's real detail instead of stretching a small copy.
  let NW = 0, NH = 0, fit = 1, layout = null;
  if (content && vw && vh) {
    const pad = 12;
    const dpr = window.devicePixelRatio || 1;
    if (content.kind === "img") {
      NW = content.w / dpr; NH = content.h / dpr;
      fit = Math.min((vw - pad * 2) / NW, (vh - pad * 2) / NH);
      layout = <img src={content.src} alt={doc.title} draggable={false} style={{ width: NW, height: NH, display: "block", borderRadius: 6 / fit, imageRendering: "auto" }} />;
    } else {
      NW = content.pages[0].w / dpr;
      const hs = content.pages.map((p) => (NW * p.h) / p.w);
      fit = Math.min(vw - pad * 2, 820) / NW;
      const gap = 10 / fit;
      NH = hs.reduce((a, b) => a + b, 0) + gap * (hs.length - 1);
      layout = (
        <div style={{ width: NW }}>
          {content.pages.map((p, k) => <img key={k} src={p.url} loading={k > 1 ? "lazy" : "eager"} decoding="async" alt={`${doc.title} page ${k + 1}`} draggable={false} style={{ width: NW, height: hs[k], display: "block", marginTop: k ? gap : 0, background: "#fff", borderRadius: 4 / fit }} />)}
        </div>
      );
    }
  }

  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden">
      {needPw ? (
        <form onSubmit={(e) => { e.preventDefault(); if (pw) { setContent(null); setTryPw(pw); } }} className="absolute inset-x-6 top-[18%] mx-auto max-w-sm rounded-2xl bg-white p-5 text-navy">
          <p className="text-base font-extrabold">This PDF has a password</p>
          <p className="mt-1 text-xs text-slate-600">
            {/aadhaar|aadhar/i.test(doc.title)
              ? "Aadhaar PDF password: first 4 letters of the name in CAPITALS + year of birth, e.g. RAVI1990."
              : "Type the password you use to open this file."}
          </p>
          <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-gold" aria-label="PDF password" />
          {needPw === "wrong" && <p className="mt-2 text-xs font-semibold text-red-600">That password didn't work. Please check and try again.</p>}
          <button type="submit" className="mt-3 h-11 w-full rounded-xl bg-navy text-sm font-bold text-white">Open</button>
          <p className="mt-2 text-[11px] text-slate-500">The password is only used on this phone and is not saved.</p>
        </form>
      ) : err ? <p className="absolute inset-x-6 top-1/3 text-center text-sm text-white/80">{err}</p>
        : !layout ? <div className="absolute inset-0 flex items-center justify-center"><DocSpinner className="h-8 w-8" /></div>
          : <ZoomPan vw={vw} vh={vh} NW={NW} NH={NH} fit={fit} onSwipe={onSwipe}>{layout}</ZoomPan>}
    </div>
  );
}

/** Pinch / double-tap / wheel zoom and drag, with sideways swipe when not zoomed. s is the real scale; fit is the smallest. */
function ZoomPan({ vw, vh, NW, NH, fit, onSwipe, children }) {
  const minS = fit;
  const maxS = Math.max(fit * MAX_SCALE, 2);
  const [t, setT] = useState({ s: fit, x: 0, y: 0 });
  const st = useRef(t); st.current = t;
  const ptrs = useRef(new Map());
  const g = useRef({});
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const zoomed = t.s > minS * 1.01;

  const clamp = useCallback((s, x, y) => {
    s = Math.min(maxS, Math.max(minS, s));
    const cw = NW * s, ch = NH * s;
    x = cw <= vw ? (vw - cw) / 2 : Math.min(0, Math.max(vw - cw, x));
    y = ch <= vh ? (vh - ch) / 2 : Math.min(0, Math.max(vh - ch, y));
    return { s, x, y };
  }, [NW, NH, vw, vh, minS, maxS]);

  // Start fitted: centred, or at the top of a long PDF. Keep the zoom while more PDF pages arrive.
  const fitted = useRef(false);
  useEffect(() => {
    if (!fitted.current) { fitted.current = true; setT(clamp(minS, 0, 0)); }
    else setT((v) => clamp(v.s, v.x, v.y));
  }, [clamp, minS]);

  const zoomAt = (ns, px, py) => {
    const { s, x, y } = st.current;
    const k = Math.min(maxS, Math.max(minS, ns)) / s;
    setT(clamp(s * k, px - (px - x) * k, py - (py - y) * k));
  };
  const local = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const down = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    ptrs.current.set(e.pointerId, local(e));
    const pts = [...ptrs.current.values()];
    if (pts.length === 2) {
      const [a, b] = pts;
      g.current = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, t0: { ...st.current } };
    } else if (pts.length === 1) {
      g.current = { pinch: false, start: pts[0], last: pts[0], moved: 0 };
    }
  };
  const move = (e) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, local(e));
    const pts = [...ptrs.current.values()];
    if (pts.length >= 2 && g.current.pinch) {
      const [a, b] = pts;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const { d0, m0, t0 } = g.current;
      const s = Math.min(maxS, Math.max(minS, (t0.s * d) / d0));
      const k = s / t0.s;
      setT(clamp(s, m.x - (m0.x - t0.x) * k, m.y - (m0.y - t0.y) * k));
    } else if (pts.length === 1 && !g.current.pinch && g.current.last) {
      const p = pts[0];
      const dx = p.x - g.current.last.x, dy = p.y - g.current.last.y;
      g.current.last = p;
      g.current.moved += Math.abs(dx) + Math.abs(dy);
      const { s, x, y } = st.current;
      // Not zoomed: only scroll up/down (long PDFs); sideways is a swipe to the next document.
      setT(clamp(s, s > minS * 1.01 ? x + dx : x, y + dy));
    }
  };
  const up = (e) => {
    const g0 = g.current;
    const p = ptrs.current.get(e.pointerId);
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size === 1 && g0.pinch) {
      const [rest] = ptrs.current.values();
      g.current = { pinch: false, start: rest, last: rest, moved: 99 };
      return;
    }
    if (ptrs.current.size > 0 || g0.pinch || !g0.start || !p) return;
    const dx = p.x - g0.start.x, dy = p.y - g0.start.y;
    if (st.current.s <= minS * 1.01 && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { onSwipe(dx < 0 ? 1 : -1); return; }
    if (g0.moved < 12) {
      const now = Date.now();
      if (now - lastTap.current.t < 300 && Math.hypot(p.x - lastTap.current.x, p.y - lastTap.current.y) < 30) {
        zoomAt(st.current.s > minS * 1.2 ? minS : minS * 2.5, p.x, p.y);
        lastTap.current = { t: 0 };
      } else lastTap.current = { t: now, x: p.x, y: p.y };
    }
  };
  const wheel = (e) => {
    const p = local(e);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) < 4) zoomAt(st.current.s * Math.exp(-e.deltaY * 0.01), p.x, p.y);
    else if (st.current.s > minS * 1.01 || NH * minS > vh) setT(clamp(st.current.s, st.current.x - e.deltaX, st.current.y - e.deltaY));
    else zoomAt(st.current.s * Math.exp(-e.deltaY * 0.002), p.x, p.y);
  };
  useEffect(() => {
    const el = document.getElementById("df-zoom-stage");
    const h = (e) => e.preventDefault();
    el?.addEventListener("wheel", h, { passive: false });
    return () => el?.removeEventListener("wheel", h);
  }, []);

  return (
    <>
    <div id="df-zoom-stage" className="absolute inset-0 touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
      {/* Laid out at full resolution and scaled down, so it stays sharp at every zoom. */}
      <div style={{ position: "absolute", left: 0, top: 0, width: NW, height: NH, transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`, transformOrigin: "0 0" }}>
        {children}
      </div>
    </div>
      <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0B1220]/85 shadow-lg">
        <button type="button" aria-label="Zoom in" onClick={() => zoomAt(t.s * 1.6, vw / 2, vh / 2)} className="flex h-10 w-10 items-center justify-center hover:bg-white/10"><ZoomIn className="h-5 w-5" /></button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomAt(t.s / 1.6, vw / 2, vh / 2)} className="flex h-10 w-10 items-center justify-center hover:bg-white/10"><ZoomOut className="h-5 w-5" /></button>
        <button type="button" aria-label="Fit to screen" onClick={() => setT(clamp(minS, 0, 0))} className="flex h-10 w-10 items-center justify-center hover:bg-white/10"><Maximize className="h-4 w-4" /></button>
      </div>
      {!zoomed && <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[11px] text-white/60 [text-shadow:0_1px_3px_rgba(0,0,0,.6)]">Pinch or double-tap to zoom</p>}
    </>
  );
}
