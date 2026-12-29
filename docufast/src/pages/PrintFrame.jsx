import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, ExternalLink, Printer, RefreshCw } from "lucide-react";
import { PRINT_BASE, cachedShop, getPrintRef, printUrl, statusUrl } from "@/lib/printShops";
import { useAuth } from "@/lib/AuthContext";
import { clearSharedFiles, getSharedFiles, rememberShop } from "@/lib/sharedFiles";
import { closePayWindow } from "@/lib/native";
import { addMyDocument } from "@/lib/myDocuments";

// Ordering and tracking prints inside the app: the print system's customer pages run in a frame
// under the app's own top bar, so the customer never leaves the app.
export default function PrintFrame({ mode }) {
  const { slug, code } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const sharing = mode === "order" && params.get("share") === "1";
  const scan = mode === "order" ? (/^S[A-Z0-9]{5}$/.exec(String(params.get("scan") || "").toUpperCase()) || [])[0] || null : null;
  const frameRef = useRef(null);
  const [src, setSrc] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [tries, setTries] = useState(0);

  const shop = slug ? cachedShop(slug) : null;
  const title = mode === "track" ? `Order ${code}` : scan ? `Scan ${scan}` : shop ? `Print at ${shop.name}` : "Print";
  const outside = mode === "track" ? statusUrl(code) + hash : printUrl(slug, null, { scan });

  // Build the frame address once we know the customer's private print reference (so the order
  // shows under My Orders). Signed out: start straight away.
  useEffect(() => {
    let live = true;
    const build = (ref) => {
      if (!live) return;
      setSrc(mode === "track" ? statusUrl(code, { embed: true }) + hash : printUrl(slug, ref, { embed: true, scan }));
    };
    // A scan opened from My prints needs the reference (it is what opens the scan), so wait longer for it.
    if (mode === "order" && user) Promise.race([getPrintRef(), new Promise((r) => setTimeout(() => r(null), scan ? 8000 : 2500))]).then(build);
    else build(null);
    return () => { live = false; };
  }, [mode, slug, code, user, hash, scan]);

  // If the page hasn't appeared after a while, offer a retry and a way to open it outside.
  useEffect(() => {
    setLoaded(false); setSlow(false);
    const t = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(t);
  }, [src, tries]);

  // The print page tells us when an order is paid or changes, so My Orders is fresh when the customer goes there.
  useEffect(() => {
    const on = (e) => {
      if (e.origin !== PRINT_BASE || e.data?.source !== "docufast-print") return;
      // Shared from the gallery: hand the files over as soon as the print page says it is ready.
      if (e.data.type === "ready" && sharing && e.source === frameRef.current?.contentWindow) {
        getSharedFiles().then((files) => {
          if (!files.length) return;
          frameRef.current?.contentWindow?.postMessage({ source: "docufast-app", type: "files", files }, PRINT_BASE);
          clearSharedFiles();
        }).catch(() => {});
      }
      // A paid scan from the shop: save the PDF in My Documents (only our own print site's scan files).
      if (e.data.type === "saveScan" && user && e.source === frameRef.current?.contentWindow) {
        const reply = (ok) => frameRef.current?.contentWindow?.postMessage({ source: "docufast-app", type: "scanSaved", ok }, PRINT_BASE);
        let url = null;
        try { url = new URL(String(e.data.url)); } catch { url = null; }
        if (!url || url.origin !== PRINT_BASE || !/^\/api\/scans\/S[A-Z0-9]{5}\/file$/.test(url.pathname)) { reply(false); return; }
        const name = String(e.data.name || "Scan").replace(/[\\/:*?"<>|]/g, " ").trim().slice(0, 80) || "Scan";
        // Each scan goes into My Documents once, however often its page is opened again.
        const code = url.pathname.split("/")[3];
        let saved = [];
        try { saved = JSON.parse(localStorage.getItem("df_saved_scans") || "[]"); } catch { saved = []; }
        if (saved.includes(code)) { reply(true); return; }
        fetch(url.href).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("file")))).then((b) =>
          addMyDocument(new File([b], name + ".pdf", { type: "application/pdf" }), name)).then(() => {
          try { localStorage.setItem("df_saved_scans", JSON.stringify([...saved.filter((c) => c !== code), code].slice(-100))); } catch { /* full or private */ }
          reply(true);
        }, () => reply(false));
      }
      if (e.data.type === "order") {
        closePayWindow();
        try { Object.keys(sessionStorage).filter((k) => k.startsWith("df_my_prints")).forEach((k) => sessionStorage.removeItem(k)); } catch { /* ignore */ }
      }
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [sharing, user]);
  useEffect(() => { if (mode === "order" && slug) rememberShop(slug); }, [mode, slug]);

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(mode === "track" ? "/orders?type=print" : `/print/${slug}`));

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-secondary/40">
      <header className="bg-navy text-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2.5 px-4">
          <button onClick={back} aria-label="Back" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] hover:bg-white/20"><ChevronLeft className="h-5 w-5" strokeWidth={2.4} /></button>
          <h1 className="min-w-0 flex-1 truncate font-heading text-[18px] font-extrabold">{title}</h1>
          <a href={outside} target="_blank" rel="noopener" aria-label="Open in browser" title="Open in browser"
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"><ExternalLink className="h-[18px] w-[18px]" /></a>
        </div>
      </header>
      <div className="relative flex-1">
        {src && (
          <iframe
            key={src + tries}
            ref={frameRef}
            src={src}
            title={title}
            onLoad={() => setLoaded(true)}
            allow="camera; geolocation; payment; clipboard-write; web-share"
            className={`absolute inset-0 h-full w-full border-0 bg-white transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          />
        )}
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="df-print-loader" aria-hidden="true">
              <Printer className="h-12 w-12 text-navy" />
              <span className="df-print-loader-sheet" />
            </div>
            <p className="text-sm font-semibold text-foreground">{mode === "track" ? "Opening your order…" : "Getting the shop ready…"}</p>
            {slow && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">This is taking longer than usual. Check your internet.</p>
                <div className="flex justify-center gap-2">
                  <button onClick={() => setTries((n) => n + 1)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-semibold text-white"><RefreshCw className="h-4 w-4" />Try again</button>
                  <a href={outside} target="_blank" rel="noopener" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-navy"><ExternalLink className="h-4 w-4" />Open in browser</a>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
