import React from "react";
import "./loaders.css";

/*
 * Document-themed SVG illustrations used by the loading kit.
 * Each one is 120 × 120 units and scales with the `size` prop.
 * Navy and gold come from the brand variables, so they follow the theme.
 */

const NAVY = "hsl(var(--navy))";
const GOLD = "hsl(var(--gold))";
const LINE = "hsl(var(--border))";
const PAPER = "#ffffff";

function Svg({ size = 120, label, children, className }) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      fill="none"
      style={{ overflow: "visible" }}
    >
      {children}
    </svg>
  );
}

/** A sheet of paper with a folded top-right corner. */
function Sheet({ x = 24, y = 14, w = 72, h = 92, fold = 14 }) {
  return (
    <g>
      <path
        d={`M${x} ${y + 4} q0 -4 4 -4 H${x + w - fold} L${x + w} ${y + fold} V${y + h - 4} q0 4 -4 4 H${x + 4} q-4 0 -4 -4 Z`}
        fill={PAPER}
        stroke={NAVY}
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      <path d={`M${x + w - fold} ${y} V${y + fold - 3} q0 3 3 3 H${x + w}`} fill={LINE} stroke={NAVY} strokeOpacity="0.18" strokeWidth="1.5" />
    </g>
  );
}

/** A pen leaning to the right; its nib tip is at (0, 0). */
function Pen() {
  return (
    <g transform="rotate(35)">
      <path d="M0 0 L-3.2 -8 H3.2 Z" fill={NAVY} />
      <rect x="-3.6" y="-31" width="7.2" height="23" rx="1.6" fill={GOLD} />
      <rect x="-3.6" y="-36" width="7.2" height="6" rx="1.6" fill={NAVY} />
      <rect x="1.2" y="-33" width="1.6" height="11" rx="0.8" fill={NAVY} opacity="0.55" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Animated scenes                                                     */
/* ------------------------------------------------------------------ */

/** Pen writing lines on a sheet. Main "please wait" picture. */
export function PenWriting({ size, label = "Loading" }) {
  return (
    <Svg size={size} label={label}>
      <ellipse cx="60" cy="110" rx="34" ry="4" fill={NAVY} opacity="0.08" />
      <Sheet />
      <rect x="34" y="24" width="26" height="5" rx="2.5" fill={GOLD} opacity="0.9" />
      {[42, 54, 66].map((y, i) => (
        <line key={y} x1="36" y1={y} x2="86" y2={y} stroke={NAVY} strokeWidth="3" strokeLinecap="round" className={`df-pen-line df-pen-line-${i + 1}`} />
      ))}
      <line x1="36" y1="78" x2="70" y2="78" stroke={NAVY} strokeWidth="3" strokeLinecap="round" className="df-pen-line df-pen-line-4" />
      <g className="df-pen" style={{ transform: "translate(36px, 42px)" }}>
        <Pen />
      </g>
    </Svg>
  );
}

/** Folder back + front. Children are drawn between them (inside the folder). */
function Folder({ children }) {
  return (
    <g>
      <path d="M16 46 q0 -5 5 -5 H46 l7 7 H99 q5 0 5 5 V100 q0 5 -5 5 H21 q-5 0 -5 -5 Z" fill={NAVY} opacity="0.85" />
      {children}
      <g className="df-folder-front">
        <path d="M12 62 q0 -5 5 -5 H103 q5 0 5 5 L104 101 q-0.6 5 -5.6 5 H21.6 q-5 0 -5.6 -5 Z" fill={NAVY} />
        <rect x="46" y="70" width="28" height="4" rx="2" fill={GOLD} />
      </g>
    </g>
  );
}

function MiniSheet({ className, x = 38 }) {
  return (
    <g className={className}>
      <rect x={x} y="22" width="44" height="54" rx="3" fill={PAPER} stroke={NAVY} strokeOpacity="0.2" />
      <rect x={x + 7} y="31" width="18" height="3.5" rx="1.75" fill={GOLD} />
      <rect x={x + 7} y="40" width="30" height="3" rx="1.5" fill={NAVY} opacity="0.35" />
      <rect x={x + 7} y="47" width="30" height="3" rx="1.5" fill={NAVY} opacity="0.35" />
      <rect x={x + 7} y="54" width="20" height="3" rx="1.5" fill={NAVY} opacity="0.35" />
    </g>
  );
}

/** Papers dropping into a folder. Used for saving, submitting and uploading. */
export function FolderFiling({ size, label = "Saving" }) {
  return (
    <Svg size={size} label={label}>
      <ellipse cx="60" cy="112" rx="40" ry="4" fill={NAVY} opacity="0.08" />
      <Folder>
        <MiniSheet className="df-file df-file-1" x={34} />
        <MiniSheet className="df-file df-file-2" x={40} />
        <MiniSheet className="df-file df-file-3" x={37} />
      </Folder>
    </Svg>
  );
}

/** A stamp pressing a tick onto a receipt. Used while a payment is confirmed. */
export function StampPaper({ size, label = "Confirming payment" }) {
  return (
    <Svg size={size} label={label}>
      <ellipse cx="60" cy="112" rx="34" ry="4" fill={NAVY} opacity="0.08" />
      <Sheet x={26} y={30} w={68} h={78} fold={12} />
      <rect x="36" y="40" width="24" height="4" rx="2" fill={NAVY} opacity="0.35" />
      <rect x="36" y="90" width="48" height="3" rx="1.5" fill={NAVY} opacity="0.2" />
      <rect x="36" y="97" width="34" height="3" rx="1.5" fill={NAVY} opacity="0.2" />
      <g className="df-imprint">
        <circle cx="60" cy="68" r="15" stroke={GOLD} strokeWidth="3" />
        <path d="M53 68 l5 5 l9 -10" stroke={GOLD} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="df-stamp">
        <rect x="44" y="44" width="32" height="8" rx="2" fill={NAVY} />
        <rect x="55" y="22" width="10" height="23" rx="2" fill={NAVY} opacity="0.85" />
        <circle cx="60" cy="18" r="8" fill={GOLD} />
      </g>
    </Svg>
  );
}

/** A document flying from one folder to a locked folder (secure hand-off to payment). */
export function SecureHandoff({ size, label = "Opening secure payment" }) {
  return (
    <Svg size={size} label={label}>
      <ellipse cx="60" cy="104" rx="48" ry="4" fill={NAVY} opacity="0.08" />
      {/* left folder */}
      <path d="M8 62 q0 -4 4 -4 H24 l5 5 H44 q4 0 4 4 V94 q0 4 -4 4 H12 q-4 0 -4 -4 Z" fill={NAVY} opacity="0.85" />
      {/* right folder */}
      <path d="M72 62 q0 -4 4 -4 H88 l5 5 H108 q4 0 4 4 V94 q0 4 -4 4 H76 q-4 0 -4 -4 Z" fill={NAVY} />
      <g className="df-lock">
        <rect x="88" y="72" width="16" height="13" rx="2.5" fill={GOLD} />
        <path d="M91.5 72 v-4 a4.5 4.5 0 0 1 9 0 v4" stroke={GOLD} strokeWidth="2.6" fill="none" />
        <circle cx="96" cy="78" r="1.8" fill={NAVY} />
      </g>
      {/* travelling sheet */}
      <g className="df-travel">
        <rect x="16" y="40" width="22" height="28" rx="2.5" fill={PAPER} stroke={NAVY} strokeOpacity="0.25" />
        <rect x="20" y="46" width="10" height="2.5" rx="1.25" fill={GOLD} />
        <rect x="20" y="52" width="14" height="2" rx="1" fill={NAVY} opacity="0.35" />
        <rect x="20" y="57" width="14" height="2" rx="1" fill={NAVY} opacity="0.35" />
      </g>
      {/* dotted path */}
      <path d="M38 52 Q60 22 82 52" stroke={GOLD} strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" opacity="0.7" />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Still pictures for empty and error states                          */
/* ------------------------------------------------------------------ */

/** An open folder with a sheet sticking out. A lucide icon can sit on the sheet. */
export function EmptyFolder({ size = 112, icon: Icon }) {
  return (
    <div className="df-float relative" style={{ width: size, height: size }} aria-hidden="true">
      <Svg size={size}>
        <ellipse cx="60" cy="110" rx="38" ry="4" fill={NAVY} opacity="0.08" />
        <path d="M16 44 q0 -5 5 -5 H46 l7 7 H99 q5 0 5 5 V100 q0 5 -5 5 H21 q-5 0 -5 -5 Z" fill={NAVY} opacity="0.18" />
        <rect x="34" y="18" width="52" height="62" rx="4" fill={PAPER} stroke={NAVY} strokeOpacity="0.15" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M10 62 q0 -5 5 -5 H105 q5 0 5 5 L104 101 q-0.6 5 -5.6 5 H21.6 q-5 0 -5.6 -5 Z" fill={NAVY} opacity="0.32" />
        <rect x="46" y="72" width="28" height="4" rx="2" fill={GOLD} opacity="0.8" />
        {!Icon && (
          <g transform="translate(78 30)">
            <Pen />
          </g>
        )}
      </Svg>
      {Icon && (
        <span className="absolute flex items-center justify-center text-navy" style={{ left: size * 0.38, top: size * 0.2, width: size * 0.24, height: size * 0.3 }}>
          <Icon style={{ width: size * 0.2, height: size * 0.2 }} strokeWidth={1.8} />
        </span>
      )}
    </div>
  );
}

/** A torn sheet with a warning mark. */
export function TornPaper({ size = 112 }) {
  return (
    <div className="df-float" style={{ width: size, height: size }} aria-hidden="true">
      <Svg size={size}>
        <ellipse cx="60" cy="110" rx="34" ry="4" fill={NAVY} opacity="0.08" />
        <path d="M26 18 q0 -4 4 -4 H76 L92 30 V60 L84 66 L90 72 L80 80 L88 88 L82 96 V104 q0 4 -4 4 H30 q-4 0 -4 -4 Z" fill={PAPER} stroke={NAVY} strokeOpacity="0.2" strokeWidth="1.5" />
        <path d="M96 64 L104 70 L96 78 L104 86 L98 96 L100 106" stroke={NAVY} strokeOpacity="0.2" strokeWidth="1.5" fill="none" />
        <rect x="36" y="28" width="22" height="4" rx="2" fill={NAVY} opacity="0.3" />
        <rect x="36" y="38" width="34" height="3" rx="1.5" fill={NAVY} opacity="0.15" />
        <circle cx="54" cy="70" r="15" fill="hsl(var(--destructive))" opacity="0.12" />
        <rect x="52" y="60" width="4" height="12" rx="2" fill="hsl(var(--destructive))" />
        <circle cx="54" cy="77.5" r="2.4" fill="hsl(var(--destructive))" />
      </Svg>
    </div>
  );
}

/** Paper plane with a broken trail – no internet. */
export function PaperPlane({ size = 20, className }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="none" aria-hidden="true">
      <path d="M21 3 L3 10.5 L10 13 L12.5 20 Z" fill="currentColor" opacity="0.2" />
      <path d="M21 3 L3 10.5 L10 13 L12.5 20 Z M21 3 L10 13" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M4 18 l2 -2 M7.5 21 l1.5 -1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * A hand holding a plug next to a wall socket.
 * Offline: the hand tugs the plug out (with sparks). `connected`: the hand pushes it in, tick appears.
 */
export function UnpluggedCable({ size = 112, connected = false }) {
  const tone = connected ? "#059669" : NAVY;
  const SKIN = "#E0A577";
  const SKIN_DARK = "#C98A5C";
  return (
    <svg viewBox="0 0 120 60" width={size} height={size / 2} fill="none" aria-hidden="true" style={{ overflow: "visible" }}>
      {/* wall socket */}
      <rect x="92" y="10" width="26" height="36" rx="6" fill={tone} />
      <rect x="96" y="14" width="18" height="28" rx="4" fill="#ffffff" opacity="0.12" />
      <rect x="100" y="20" width="3" height="6" rx="1.5" fill="#ffffff" />
      <rect x="107" y="20" width="3" height="6" rx="1.5" fill="#ffffff" />
      <circle cx="105" cy="34" r="2.2" fill="#ffffff" />

      <g className={connected ? "df-hand-in" : "df-hand-out"}>
        {/* cable leaves the back of the plug, under the hand */}
        <path d="M52 34 C 40 46, 22 52, 2 54" stroke={tone} strokeWidth="3.5" strokeLinecap="round" />
        {/* plug */}
        <rect x="50" y="20" width="24" height="18" rx="4" fill={GOLD} />
        <rect x="74" y="23" width="9" height="3.2" rx="1.6" fill={tone} />
        <rect x="74" y="31" width="9" height="3.2" rx="1.6" fill={tone} />
        {/* arm (sleeve) coming from the left */}
        <path d="M-6 16 H24 q4 0 4 4 V38 q0 4 -4 4 H-6 Z" fill={NAVY} />
        <rect x="20" y="15" width="6" height="28" rx="2" fill={GOLD} opacity="0.9" />
        {/* palm */}
        <rect x="26" y="17" width="28" height="24" rx="10" fill={SKIN} />
        {/* fingers wrapped over the plug */}
        <rect x="46" y="15" width="16" height="7" rx="3.5" fill={SKIN} stroke={SKIN_DARK} strokeWidth="1" />
        <rect x="47" y="21.5" width="17" height="7" rx="3.5" fill={SKIN} stroke={SKIN_DARK} strokeWidth="1" />
        <rect x="46" y="28" width="16" height="7" rx="3.5" fill={SKIN} stroke={SKIN_DARK} strokeWidth="1" />
        {/* thumb underneath */}
        <path d="M34 40 q10 6 20 0" stroke={SKIN_DARK} strokeWidth="5" strokeLinecap="round" />
      </g>

      {/* sparks in the gap while unplugged */}
      {!connected && (
        <g className="df-spark" stroke={GOLD} strokeWidth="2.2" strokeLinecap="round">
          <path d="M84 12 l2 -6" />
          <path d="M86 28 h4" />
          <path d="M84 44 l2 6" />
        </g>
      )}
      {connected && <path d="M84 4 l3.5 3.5 l7 -8" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

/** A magnifying glass over a sheet. `searching` moves it across the lines; otherwise shows a "?" (nothing found). */
export function SearchPaper({ size = 120, searching = false, label }) {
  return (
    <Svg size={size} label={label}>
      <ellipse cx="60" cy="110" rx="34" ry="4" fill={NAVY} opacity="0.08" />
      <Sheet x={22} y={14} w={66} h={88} fold={13} />
      <rect x="32" y="26" width="24" height="4.5" rx="2.25" fill={GOLD} opacity="0.9" />
      {[40, 50, 60, 70, 80].map((y, i) => (
        <rect key={y} x="32" y={y} width={i % 2 ? 34 : 46} height="3.2" rx="1.6" fill={NAVY} opacity={searching ? 0.25 : 0.12} />
      ))}
      <g className={searching ? "df-scan" : "df-float"}>
        <g transform={searching ? "translate(0 0)" : "translate(18 18)"}>
          <circle cx="62" cy="58" r="17" fill="#ffffff" fillOpacity="0.55" stroke={NAVY} strokeWidth="5" />
          <path d="M74.5 70.5 L88 84" stroke={NAVY} strokeWidth="7" strokeLinecap="round" />
          <path d="M76 72 L88 84" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
          {!searching && (
            <text x="62" y="65" textAnchor="middle" fontSize="20" fontWeight="800" fill={GOLD} fontFamily="ui-sans-serif, system-ui, sans-serif">?</text>
          )}
          {searching && <path d="M53 52 a10 10 0 0 1 8 -5" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />}
        </g>
      </g>
    </Svg>
  );
}
