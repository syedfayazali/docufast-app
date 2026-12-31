import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Image } from "@/components/ui/image";
import { cachedBanners, loadBanners } from "@/lib/banners";

// Home promotions: slides one by one every few seconds; swipe to move; pauses while touched.
const EVERY_MS = 4500;

// A silent looping clip. Plays only while on screen (saves data and battery); phones that ask
// for less motion or data saving get the still cover instead.
function BannerVideo({ src, poster }) {
  const ref = useRef(null);
  const still = typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || navigator.connection?.saveData);
  useEffect(() => {
    const v = ref.current;
    if (!v || still || !("IntersectionObserver" in window)) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && e.intersectionRatio > 0.5) v.play().catch(() => {}); else v.pause(); }, { threshold: [0, 0.5, 1] });
    io.observe(v);
    return () => io.disconnect();
  }, [still]);
  if (still && poster) return <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />;
  return <video ref={ref} src={src} poster={poster || undefined} muted loop playsInline preload="metadata" disablePictureInPicture className="pointer-events-none absolute inset-0 h-full w-full object-cover" />;
}

function Slide({ b, eager }) {
  const inner = (
    <div className="relative h-full overflow-hidden rounded-2xl p-5 text-white" style={{ backgroundColor: b.bg_color || "#0A1D4D" }}>
      {b.video_url ? (
        <BannerVideo src={b.video_url} poster={b.image_url} />
      ) : b.image_url && (
        <Image src={b.image_url} fittingType="fill" alt="" loading={eager ? "eager" : "lazy"} className="absolute inset-0 h-full w-full" />
      )}
      {(b.image_url || b.video_url) && (b.title || b.subtitle) && <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/30 to-transparent" />}
      <div className={`relative flex h-full flex-col justify-center ${b.image_url || b.video_url ? "max-w-[64%]" : "pr-6"}`}>
        {b.title && <h2 className="font-heading text-lg font-bold leading-snug">{b.title}</h2>}
        {b.subtitle && <p className="mt-1 line-clamp-2 text-sm text-white/85">{b.subtitle}</p>}
        {b.cta_label && (
          <span className="mt-3 inline-flex w-fit items-center rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-navy">{b.cta_label}</span>
        )}
      </div>
    </div>
  );
  const to = b.cta_link || (b.cta_label ? "/services" : null);
  if (!to) return inner;
  if (/^https?:\/\//.test(to)) return <a href={to} target="_blank" rel="noopener" className="block h-full">{inner}</a>;
  return <Link to={to} className="block h-full">{inner}</Link>;
}

export default function BannerCarousel() {
  const [items, setItems] = useState(() => cachedBanners() || []);
  const [at, setAt] = useState(0);
  const track = useRef(null);
  const paused = useRef(false);

  useEffect(() => { loadBanners().then(setItems).catch(() => {}); }, []);

  // Follow the customer's swipes.
  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== at) setAt(i);
  };
  const go = (i) => {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  // Auto-advance (not while touched, hidden, or when the phone asks for less motion).
  useEffect(() => {
    if (items.length < 2) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const t = setInterval(() => {
      if (paused.current || document.visibilityState !== "visible") return;
      go((at + 1) % items.length);
    }, EVERY_MS);
    return () => clearInterval(t);
  }, [items.length, at]);

  if (!items.length) return null;

  return (
    <section className="mb-4" aria-roledescription="carousel" aria-label="Offers and news">
      <div
        ref={track}
        onScroll={onScroll}
        onPointerDown={() => { paused.current = true; }}
        onPointerUp={() => { setTimeout(() => { paused.current = false; }, 2500); }}
        onTouchStart={() => { paused.current = true; }}
        onTouchEnd={() => { setTimeout(() => { paused.current = false; }, 2500); }}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-2xl shadow-card"
        style={{ scrollbarWidth: "none" }}
      >
        {items.map((b, i) => (
          <div key={b.id} className="h-[148px] w-full shrink-0 snap-center" aria-roledescription="slide" aria-label={`${i + 1} of ${items.length}`}>
            <Slide b={b} eager={i === 0} />
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5">
          {items.map((b, i) => (
            <button
              key={b.id}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show offer ${i + 1}`}
              aria-current={i === at}
              className="flex h-6 items-center"
            >
              <span className={`h-1.5 rounded-full transition-all duration-300 ${i === at ? "w-5 bg-navy" : "w-1.5 bg-slate-300"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
