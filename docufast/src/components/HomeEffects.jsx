import React, { useMemo } from "react";
import { usePrefersReducedMotion } from "@/components/SearchHintTicker";

// The moving look behind the Home header: snow, rain, confetti, kites, petals, sparks, stars, mist, sun.
// Only transform/opacity animate (cheap on old phones), nothing can be tapped, and phones set to
// "reduce motion" get the same picture standing still.
const R = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const n1 = (v) => Math.round(v * 10) / 10;
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

const fall = (i, dur, anim) => ({
  left: `${n1(R(i, 1) * 100)}%`, "--dx": `${n1((R(i, 2) - 0.5) * 50)}px`, "--y": `${n1(R(i, 3) * 250)}px`,
  animation: `${anim} ${dur}s linear ${-n1(R(i, 4) * dur)}s infinite`,
});
const fixed = (i, top, anim, dur) => ({
  left: `${n1(R(i, 1) * 96)}%`, top: `${top}px`, "--y": "0px",
  animation: `${anim} ${dur}s ease-in-out ${-n1(R(i, 4) * dur)}s infinite`,
});
const stars = (n, maxTop) => list(n, (i) => {
  const s = n1(1.5 + R(i, 6) * 2);
  return { o: fixed(i, n1(6 + R(i, 3) * maxTop), "dfhTwinkle", n1(2 + R(i, 5) * 3)), s: { width: s, height: s, borderRadius: "50%", background: "#fff", boxShadow: "0 0 6px rgba(255,255,255,.8)" } };
});
const MOON = { o: { right: 30, top: 70, "--y": "0px" }, s: { width: 30, height: 30, borderRadius: "50%", boxShadow: "9px 5px 0 0 #FDF0C4" } };

function particles(look) {
  switch (look) {
    case "snow": return list(36, (i) => { const s = n1(3 + R(i, 6) * 5); return { o: fall(i, n1(6 + R(i, 5) * 6), "dfhFall"), s: { width: s, height: s, borderRadius: "50%", background: "#fff", opacity: n1(0.55 + R(i, 7) * 0.4) } }; });
    case "rain": return list(48, (i) => ({ o: fall(i, n1(0.7 + R(i, 5) * 0.5), "dfhRain"), s: { width: 1.5, height: n1(12 + R(i, 6) * 10), borderRadius: 1, background: "rgba(255,255,255,.5)", transform: "rotate(12deg)" } }));
    case "newyear": { const c = ["#FFC107", "#FFFFFF", "#7DD3FC", "#F9A8D4", "#86EFAC"]; return list(32, (i) => ({ o: fall(i, n1(5 + R(i, 5) * 5), "dfhSpin"), s: { width: 6, height: 10, borderRadius: 1.5, background: c[i % c.length] } })); }
    case "bathukamma": { const c = ["#F472B6", "#FACC15", "#C084FC", "#FB923C"]; return list(26, (i) => ({ o: fall(i, n1(7 + R(i, 5) * 5), "dfhSpin"), s: { width: 10, height: 6, borderRadius: "50%", background: c[i % c.length] } })); }
    case "diwali": return list(28, (i) => { const s = n1(3 + R(i, 6) * 2); return { o: fall(i, n1(3 + R(i, 5) * 3), "dfhRise"), s: { width: s, height: s, borderRadius: "50%", background: "#FFD54F", boxShadow: "0 0 8px #FFC107" } }; });
    case "sunny": return [{ o: { right: -60, top: -70, "--y": "0px", animation: "dfhGlow 6s ease-in-out infinite" }, s: { width: 190, height: 190, borderRadius: "50%", background: "radial-gradient(circle,rgba(255,214,79,.7) 0%,rgba(255,193,7,.25) 38%,rgba(255,193,7,0) 70%)" } }]
      .concat(list(12, (i) => ({ o: fall(i, n1(8 + R(i, 5) * 5), "dfhRise"), s: { width: 3, height: 3, borderRadius: "50%", background: "rgba(255,236,170,.75)" } })));
    case "mist": return list(3, (i) => ({ o: { left: "-20%", width: "140%", top: [40, 120, 190][i], "--y": "0px", animation: `dfhMist ${[11, 14, 9][i]}s ease-in-out ${-i * 3}s infinite` }, s: { width: "100%", height: 56, borderRadius: "50%", background: "rgba(255,255,255,.13)", filter: "blur(14px)" } }))
      .concat(list(10, (i) => ({ o: fall(i, n1(12 + R(i, 5) * 6), "dfhFall"), s: { width: 3, height: 3, borderRadius: "50%", background: "rgba(255,255,255,.45)" } })));
    case "night": return stars(28, 230).concat([MOON]);
    case "eid": {
      const lantern = (left, len, dur) => ({
        o: { left: `${left}%`, top: 0, width: 16, height: len + 24, "--y": "0px", transformOrigin: "50% 0", background: `linear-gradient(rgba(255,193,7,.7),rgba(255,193,7,.7)) 50% 0/1px ${len}px no-repeat`, animation: `dfhSwing ${dur}s ease-in-out infinite` },
        s: { marginTop: len, width: 16, height: 22, borderRadius: "5px 5px 7px 7px", background: "#FFC107", boxShadow: "0 0 14px rgba(255,193,7,.75)" },
      });
      return stars(16, 220).concat([lantern(44, 18, 3.2), lantern(53, 34, 3.8), MOON]);
    }
    case "sankranti": {
      const c = [["#F97316", "#FDE047"], ["#22C55E", "#FFFFFF"], ["#EC4899", "#FDE047"], ["#38BDF8", "#FFFFFF"], ["#A855F7", "#FDE047"], ["#EF4444", "#FFFFFF"]];
      return list(6, (i) => ({ o: { ...fixed(i, n1(30 + R(i, 3) * 160), "dfhKite", n1(4 + R(i, 5) * 3)), "--dx": `${n1((R(i, 2) - 0.5) * 40)}px` }, s: { width: 16, height: 16, transform: "rotate(45deg)", borderRadius: 2, background: `linear-gradient(135deg,${c[i][0]} 50%,${c[i][1]} 50%)`, boxShadow: "0 2px 6px rgba(0,0,0,.25)" } }));
    }
    default: return [];
  }
}

export default function HomeEffects({ look }) {
  const still = usePrefersReducedMotion();
  const items = useMemo(() => particles(look), [look]);
  if (!items.length) return null;
  return (
    <div aria-hidden="true" data-look={look} className={`df-home-fx pointer-events-none absolute inset-0 overflow-hidden rounded-b-[26px] ${still ? "df-still" : ""}`}>
      {items.map((p, i) => (
        <div key={`${look}-${i}`} className="dfh-p" style={p.o}><div style={p.s} /></div>
      ))}
    </div>
  );
}
