import { showSplash, hideSplash } from "@/lib/splash";
import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/components/Logo";
import {
  PenWriting,
  FolderFiling,
  StampPaper,
  SecureHandoff,
  EmptyFolder,
  TornPaper,
  PaperPlane,
  UnpluggedCable,
  SearchPaper,
} from "./DocIllustrations";
import OfflinePerson from "./OfflinePerson";
import "./loaders.css";

export { PenWriting, FolderFiling, StampPaper, SecureHandoff, EmptyFolder, TornPaper, PaperPlane, UnpluggedCable, OfflinePerson, SearchPaper };

/* ================================================================== */
/* 1. Small loaders                                                    */
/* ================================================================== */

/**
 * DocSpinner – a tiny page whose lines fill in turn. Drop-in for the old spinning circle.
 * Takes the text colour, so it works on navy, gold and white buttons.
 */
export function DocSpinner({ className, size = 16, label = "Loading" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      role="status"
      aria-label={label}
      fill="none"
    >
      <g className="df-spin-page">
        <path d="M6 2.75h8.5L19 7.25V20a1.25 1.25 0 0 1-1.25 1.25H6A1.25 1.25 0 0 1 4.75 20V4A1.25 1.25 0 0 1 6 2.75Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M14.25 2.75V7.5h4.75" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <rect className="df-spin-line df-spin-line-1" x="8" y="10.5" width="8" height="1.8" rx="0.9" fill="currentColor" />
        <rect className="df-spin-line df-spin-line-2" x="8" y="14" width="8" height="1.8" rx="0.9" fill="currentColor" />
        <rect className="df-spin-line df-spin-line-3" x="8" y="17.5" width="5" height="1.8" rx="0.9" fill="currentColor" />
      </g>
    </svg>
  );
}

/** ButtonLoader – spinner + text for buttons that are busy ("Sending…", "Saving…"). */
export function ButtonLoader({ children = "Please wait…", className }) {
  return (
    <span className={cn("inline-flex items-center justify-center gap-2", className)}>
      <DocSpinner />
      <span>{children}</span>
    </span>
  );
}

/** InlineLoader – centred picture + short text, for a section that is still loading. */
export function InlineLoader({ message = "Loading…", className, size = 72, kind = "pen" }) {
  const Pic = kind === "folder" ? FolderFiling : PenWriting;
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 py-8 text-center", className)} role="status" aria-live="polite">
      <Pic size={size} label={message} />
      <p className="text-xs font-medium text-muted-foreground">{message}</p>
    </div>
  );
}

/* ================================================================== */
/* 2. Full-screen loaders                                              */
/* ================================================================== */

const TIPS = [
  "Preparing your documents…",
  "Sorting your files…",
  "Almost ready…",
];

/** FullPageLoader – app start and sign-in check: keeps the DocuFast logo splash (index.html) on screen. */
export function FullPageLoader({ message }) {
  useEffect(() => { showSplash(); return () => hideSplash(); }, []);
  // The splash page is part of index.html; if it was removed (tests), show the logo here instead.
  if (typeof document !== "undefined" && document.getElementById("df-splash")) return <span className="sr-only" role="status">{message || "Opening DocuFast…"}</span>;
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-navy px-6 text-white" role="status" aria-live="polite">
      <Logo height={56} nameSize={22} variant="light" />
      <p className="text-sm text-white/75">{message || "Opening DocuFast…"}</p>
    </div>
  );
}

/** PageFallback – a page's code is still downloading (usually a blink). Shows a small spinner only if slow. */
export function PageFallback() {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), 250); return () => clearTimeout(t); }, []);
  if (!show) return null;
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Loading">
      <DocSpinner className="h-6 w-6 text-navy" />
    </div>
  );
}

/** HandoffScreen – shown while the app moves to the secure payment address and back. */
export function HandoffScreen({ back = false }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white px-6 text-center" role="status" aria-live="polite">
      <SecureHandoff size={150} label={back ? "Taking you back" : "Opening secure payment"} />
      <div>
        <p className="font-heading text-lg font-bold text-navy">{back ? "Taking you back…" : "Opening secure payment…"}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {back ? "Bringing your documents back to your account." : "Your details are carried over safely. This takes a second."}
        </p>
      </div>
    </div>
  );
}

/** PaymentProcessing – overlay while the server confirms a payment. */
export function PaymentProcessing({ open = true, message = "Confirming your payment…" }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-6 backdrop-blur-sm" style={{ backgroundColor: "hsl(var(--navy) / 0.6)" }} role="alertdialog" aria-live="assertive" aria-label={message}>
      <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-navy">
        <div className="flex justify-center">
          <StampPaper size={132} label={message} />
        </div>
        <p className="mt-2 font-heading text-lg font-bold text-navy">{message}</p>
        <p className="mt-1 text-sm text-muted-foreground">Please don't close this page or press back.</p>
      </div>
    </div>
  );
}

/** SavingOverlay – files going into a folder while something is submitted. */
export function SavingOverlay({ open = true, message = "Submitting your application…", note = "Keep this page open." }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-6 backdrop-blur-sm" style={{ backgroundColor: "hsl(var(--navy) / 0.5)" }} role="status" aria-live="polite">
      <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-navy">
        <div className="flex justify-center">
          <FolderFiling size={128} label={message} />
        </div>
        <p className="mt-2 font-heading text-lg font-bold text-navy">{message}</p>
        {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
      </div>
    </div>
  );
}

/* ================================================================== */
/* 3. Upload progress                                                  */
/* ================================================================== */

/** UploadProgress – a file filling a folder, with a percentage bar. Pass 0–100, or nothing for "working". */
export function UploadProgress({ percent, fileName, className }) {
  const known = typeof percent === "number";
  const value = known ? Math.max(0, Math.min(100, Math.round(percent))) : 100;
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl border border-border bg-white p-3 shadow-card", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={known ? value : undefined}>
      <FolderFiling size={44} label="Uploading" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-semibold text-foreground">{fileName || "Uploading document"}</span>
          <span className="shrink-0 font-mono text-muted-foreground">{known ? `${value}%` : "…"}</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
          <div className="df-progress-stripes h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${value}%`, opacity: known ? 1 : 0.6 }} />
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/* 4. Skeletons – paper-shaped placeholders                            */
/* ================================================================== */

function Bar({ className }) {
  return <div className={cn("df-shimmer rounded-full", className)} />;
}

/** ServiceCardSkeleton – matches ServiceCard (icon, name, short text, price). */
export function ServiceCardSkeleton() {
  return (
    <div className="df-paper flex items-center gap-3 rounded-2xl border border-border p-4 shadow-card" aria-hidden="true">
      <div className="df-shimmer h-11 w-11 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2">
        <Bar className="h-3.5 w-2/3" />
        <Bar className="h-2.5 w-11/12" />
      </div>
      <Bar className="h-4 w-12" />
    </div>
  );
}

/** ListRowSkeleton – an application / payment / appointment row, with a folder tab. */
export function ListRowSkeleton() {
  return (
    <div className="relative mt-2 rounded-2xl border border-border bg-white p-4 shadow-card" aria-hidden="true">
      <span className="df-folder-tab" />
      <div className="flex items-center justify-between">
        <Bar className="h-3 w-28" />
        <Bar className="h-5 w-16" />
      </div>
      <Bar className="mt-3 h-3.5 w-3/4" />
      <Bar className="mt-2 h-2.5 w-1/2" />
    </div>
  );
}

/** NotificationSkeleton – dot + two lines. */
export function NotificationSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-white p-4 shadow-card" aria-hidden="true">
      <div className="df-shimmer mt-1 h-2.5 w-2.5 shrink-0 rounded-full" />
      <div className="flex-1 space-y-2">
        <Bar className="h-3.5 w-2/3" />
        <Bar className="h-2.5 w-full" />
        <Bar className="h-2 w-20" />
      </div>
    </div>
  );
}

/** DetailSkeleton – a full document page: title, facts, steps. */
export function DetailSkeleton() {
  return (
    <div className="df-paper rounded-2xl border border-border p-5 shadow-card" aria-hidden="true">
      <div className="flex items-center gap-3">
        <div className="df-shimmer h-12 w-12 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Bar className="h-4 w-1/2" />
          <Bar className="h-2.5 w-1/3" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-border p-3">
            <Bar className="h-2 w-10" />
            <Bar className="mt-2 h-3.5 w-14" />
          </div>
        ))}
      </div>
      <div className="mt-5 space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="df-shimmer h-6 w-6 shrink-0 rounded-full" />
            <Bar className={cn("h-3", i % 2 ? "w-2/3" : "w-5/6")} />
          </div>
        ))}
      </div>
      <Bar className="mt-6 h-11 w-full rounded-xl" />
    </div>
  );
}

/** TimelineSkeleton – status steps of an application. */
export function TimelineSkeleton({ steps = 4 }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-5 shadow-card" aria-hidden="true">
      <Bar className="h-3.5 w-32" />
      <div className="mt-4">
        {Array.from({ length: steps }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className="df-shimmer h-5 w-5 rounded-full" />
              {i < steps - 1 && <div className="my-1 w-0.5 flex-1 bg-border" style={{ minHeight: 26 }} />}
            </div>
            <div className="flex-1 pb-4">
              <Bar className="h-3 w-1/2" />
              <Bar className="mt-2 h-2.5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** MembershipCardSkeleton – navy card with shimmering photo and name. */
export function MembershipCardSkeleton() {
  return (
    <div className="relative aspect-[1.6] w-full overflow-hidden rounded-2xl bg-navy p-5 shadow-navy" aria-hidden="true">
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/5" />
      <div className="flex items-center gap-3">
        <div className="h-14 w-14 rounded-full bg-white/15" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-1/2 rounded-full bg-white/20" />
          <div className="h-2.5 w-1/3 rounded-full bg-white/10" />
        </div>
      </div>
      <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between">
        <div className="space-y-2">
          <div className="h-2 w-16 rounded-full bg-white/10" />
          <div className="h-3.5 w-28 rounded-full" style={{ backgroundColor: "hsl(var(--gold) / 0.6)" }} />
        </div>
        <div className="h-8 w-8 rounded-lg bg-white/15" />
      </div>
    </div>
  );
}

/** SkeletonList – repeat any skeleton row a few times. */
export function SkeletonList({ count = 3, as: Row = ListRowSkeleton, className }) {
  return (
    <div className={cn("space-y-3", className)} role="status" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <Row key={i} />
      ))}
    </div>
  );
}

/* ================================================================== */
/* 5. Error and offline                                                */
/* ================================================================== */

/** ErrorState – torn paper and a "Try again" button. */
export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this page. Check your internet and try again.",
  onRetry,
  retryLabel = "Try again",
  className,
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-white px-6 py-10 text-center", className)} role="alert">
      <TornPaper size={104} />
      <h3 className="mt-2 font-heading text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>}
      {onRetry && (
        <button onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">
          <RefreshCw className="h-4 w-4" /> {retryLabel}
        </button>
      )}
    </div>
  );
}

/** OfflineBanner – appears at the top when the phone loses internet, and briefly when it is back. */
export function OfflineBanner() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [showBack, setShowBack] = useState(false);

  useEffect(() => {
    let timer;
    const goOff = () => { setOnline(false); setShowBack(false); };
    const goOn = () => {
      setOnline(true);
      setShowBack(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShowBack(false), 2500);
    };
    window.addEventListener("offline", goOff);
    window.addEventListener("online", goOn);
    return () => {
      window.removeEventListener("offline", goOff);
      window.removeEventListener("online", goOn);
      clearTimeout(timer);
    };
  }, []);

  if (online && !showBack) return null;
  return <OfflineCard online={online} />;
}

/** OfflineCard – a card above the bottom menu with the offline person picture. */
export function OfflineCard({ online = false, className }) {
  const [hidden, setHidden] = useState(false);
  if (hidden && !online) return null;
  return (
    <div className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5rem)]", className)} role="status" aria-live="polite">
      <div
        key={online ? "on" : "off"}
        className={cn(
          "df-pop-in pointer-events-auto w-full max-w-sm rounded-3xl border px-5 pb-5 pt-3 text-center shadow-navy",
          online ? "border-emerald-200 bg-emerald-50" : "border-border bg-white"
        )}
      >
        <div className="flex justify-center">
          <OfflinePerson size={190} connected={online} />
        </div>
        <p className={cn("mt-1 font-heading text-base font-bold", online ? "text-emerald-700" : "text-navy")}>
          {online ? "You're back online" : "No internet connection"}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {online ? "Everything is connected again." : "Check your Wi-Fi or mobile data. Your details are kept."}
        </p>
        {!online && (
          <button onClick={() => setHidden(true)} className="mt-3 text-xs font-semibold text-muted-foreground underline underline-offset-2">
            Hide
          </button>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* 6. Search                                                           */
/* ================================================================== */

/** SearchingLoader – magnifier scanning a sheet while results are found. */
export function SearchingLoader({ query, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-border bg-white px-6 py-8 text-center shadow-card", className)} role="status" aria-live="polite">
      <SearchPaper size={104} searching label="Searching" />
      <p className="mt-1 text-sm font-semibold text-navy">Searching{query ? ` for "${query}"` : ""}…</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Looking through all our services.</p>
    </div>
  );
}

/** SearchNotFound – nothing matched. Offers suggestion chips and a way to ask the team. */
export function SearchNotFound({ query, suggestions = [], onPick, helpLink, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-white px-6 py-8 text-center", className)} role="status" aria-live="polite">
      <SearchPaper size={112} label="No results" />
      <h3 className="mt-1 font-heading text-base font-semibold text-foreground">
        No services found{query ? <> for "<span className="text-navy">{query}</span>"</> : ""}
      </h3>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">Check the spelling or try a shorter word.</p>
      {suggestions.length > 0 && (
        <>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Try searching</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {suggestions.map((w) => (
              <button key={w} onClick={() => onPick?.(w)} className="rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs font-semibold text-navy">
                {w}
              </button>
            ))}
          </div>
        </>
      )}
      {helpLink}
    </div>
  );
}
