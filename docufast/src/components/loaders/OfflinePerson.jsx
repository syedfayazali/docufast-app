import React from "react";
import "./loaders.css";

/*
 * Original illustration: a person holding up a phone with no signal, cables pulled apart,
 * an "OFFLINE" speech bubble and a stuck loading ring. `connected` shows the happy version:
 * smile, cables joined, "ONLINE" bubble and a green tick.
 */
const NAVY = "hsl(var(--navy))";
const GOLD = "hsl(var(--gold))";
const SKIN = "#F0B48A";
const SKIN_SHADE = "#D9946A";
const HAIR = "#1F2433";
const RED = "#E5484D";
const GREEN = "#059669";

export default function OfflinePerson({ size = 180, connected = false }) {
  const accent = connected ? GREEN : RED;
  return (
    <svg viewBox="0 0 200 180" width={size} height={(size * 180) / 200} fill="none" aria-hidden="true" style={{ overflow: "visible" }}>
      {/* soft backdrop */}
      <circle cx="100" cy="98" r="78" fill="#EEF1F7" />
      <ellipse cx="100" cy="176" rx="46" ry="4" fill={NAVY} opacity="0.08" />

      {/* speech bubble */}
      <g className="df-bob">
        <rect x="128" y="22" width="62" height="22" rx="6" fill="#fff" stroke={accent} strokeOpacity="0.5" strokeWidth="1.5" />
        <path d="M138 44 l-4 9 l11 -9 Z" fill="#fff" stroke={accent} strokeOpacity="0.5" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="136" y="43" width="12" height="3" fill="#fff" />
        <text x="159" y="37.5" textAnchor="middle" fontSize="10.5" fontWeight="800" letterSpacing="0.6" fill={connected ? GREEN : NAVY} fontFamily="ui-sans-serif, system-ui, sans-serif">
          {connected ? "ONLINE" : "OFFLINE"}
        </text>
      </g>

      {/* loading ring (stuck) / tick (connected) */}
      <g transform="translate(166 84)">
        <circle r="11" stroke="#DDE2EC" strokeWidth="4" />
        {connected ? (
          <>
            <circle r="11" stroke={GREEN} strokeWidth="4" />
            <path d="M-5 0 l3.5 3.5 l6.5 -7" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <circle r="11" stroke={RED} strokeWidth="4" strokeLinecap="round" strokeDasharray="17 52" className="df-ring" />
        )}
      </g>

      {/* frustration marks */}
      {!connected && (
        <g stroke={RED} strokeWidth="2.4" strokeLinecap="round" className="df-spark">
          <path d="M22 30 l7 5" /><path d="M20 42 h8" /><path d="M28 20 l3 7" />
        </g>
      )}

      {/* body: shirt */}
      <path d="M62 180 C 62 150, 70 132, 100 130 C 130 132, 138 150, 138 180 Z" fill={NAVY} />
      <path d="M90 131 L100 144 L110 131" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" />

      {/* arm on hip: shoulder -> elbow out -> hand back on the waist */}
      <path d="M126 137 C 138 140, 146 146, 150 154" stroke={NAVY} strokeWidth="13" strokeLinecap="round" />
      <path d="M150 155 C 154 163, 149 170, 138 172" stroke={SKIN} strokeWidth="10" strokeLinecap="round" />
      <ellipse cx="136" cy="172" rx="6" ry="5" fill={SKIN} stroke={SKIN_SHADE} strokeWidth="0.8" />
      {/* raised arm holding the phone */}
      <g className={connected ? "" : "df-shake"} style={{ transformOrigin: "72px 138px", transformBox: "view-box" }}>
        <path d="M74 140 C 62 128, 56 112, 58 98" stroke={NAVY} strokeWidth="13" strokeLinecap="round" />
        <path d="M58 100 C 58 88, 58 80, 60 72" stroke={SKIN} strokeWidth="11" strokeLinecap="round" />
        {/* phone */}
        <g transform="rotate(-14 58 52)">
          <rect x="45" y="32" width="26" height="42" rx="5" fill={NAVY} />
          <rect x="48" y="36" width="20" height="33" rx="2.5" fill="#fff" />
          {/* wifi on screen */}
          <g transform="translate(58 58)" stroke={connected ? GREEN : "#9AA3B5"} strokeWidth="2" strokeLinecap="round" fill="none">
            <path d="M-7 -5 a10 10 0 0 1 14 0" />
            <path d="M-4.5 -2 a6 6 0 0 1 9 0" />
            <circle cx="0" cy="1.5" r="1.4" fill={connected ? GREEN : "#9AA3B5"} stroke="none" />
          </g>
          {!connected && <path d="M50 44 L66 62" stroke={RED} strokeWidth="2.6" strokeLinecap="round" />}
        </g>
        {/* fingers around the phone */}
        <rect x="52" y="66" width="16" height="9" rx="4.5" fill={SKIN} />
        <rect x="51" y="60" width="7" height="9" rx="3.5" fill={SKIN} stroke={SKIN_SHADE} strokeWidth="0.8" />
      </g>

      {/* neck + head */}
      <rect x="94" y="114" width="12" height="16" rx="4" fill={SKIN_SHADE} />
      <ellipse cx="100" cy="96" rx="19" ry="22" fill={SKIN} />
      {/* hair (bob) */}
      <path d="M80 104 C 74 80, 86 66, 101 66 C 116 66, 127 78, 121 104 C 120 112, 123 118, 120 122 C 117 112, 117 100, 114 90 C 106 86, 96 82, 90 78 C 86 86, 84 96, 84 108 C 84 114, 84 118, 81 122 C 78 118, 81 110, 80 104 Z" fill={HAIR} />
      {/* ear */}
      <ellipse cx="119" cy="99" rx="3" ry="4.5" fill={SKIN_SHADE} />
      {/* eyebrows */}
      {connected ? (
        <g stroke={HAIR} strokeWidth="2" strokeLinecap="round"><path d="M88 89 q4 -3 8 0" /><path d="M104 89 q4 -3 8 0" /></g>
      ) : (
        <g stroke={HAIR} strokeWidth="2" strokeLinecap="round"><path d="M88 88 l8 3" /><path d="M112 88 l-8 3" /></g>
      )}
      {/* eyes */}
      <circle cx="92" cy="96" r="1.9" fill={HAIR} />
      <circle cx="108" cy="96" r="1.9" fill={HAIR} />
      {/* mouth */}
      {connected ? (
        <path d="M93 106 q7 6 14 0" stroke={HAIR} strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M94 109 q6 -5 12 0" stroke={HAIR} strokeWidth="2" strokeLinecap="round" />
      )}
      <circle cx="88" cy="103" r="2.6" fill={RED} opacity="0.18" />
      <circle cx="112" cy="103" r="2.6" fill={RED} opacity="0.18" />

      {/* cable ends */}
      <g className={connected ? "" : "df-plug-l"}>
        <path d="M2 176 C 8 156, 18 150, 30 150" stroke={NAVY} strokeWidth="3.5" strokeLinecap="round" />
        <rect x="28" y="143" width="16" height="13" rx="3" fill={GOLD} />
        <rect x="44" y="145.5" width="7" height="2.6" rx="1.3" fill={NAVY} />
        <rect x="44" y="151" width="7" height="2.6" rx="1.3" fill={NAVY} />
      </g>
      {connected ? (
        <g className="df-pop-in">
          {/* the other end, now pushed onto the plug */}
          <rect x="47" y="142" width="16" height="15" rx="3" fill={NAVY} />
          <path d="M62 150 C 70 150, 72 164, 66 178" stroke={NAVY} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M34 134 l3.5 3.5 l7 -8" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <>
          <g className="df-plug-r">
            <path d="M198 178 C 194 166, 186 162, 176 162" stroke={NAVY} strokeWidth="3.5" strokeLinecap="round" />
            <rect x="160" y="155" width="17" height="15" rx="3" fill={NAVY} />
            <rect x="162.5" y="158.5" width="3" height="3" rx="1" fill="#fff" opacity="0.8" />
            <rect x="162.5" y="164" width="3" height="3" rx="1" fill="#fff" opacity="0.8" />
          </g>
          <g className="df-spark" stroke={RED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M56 138 l-3 5 h4 l-3 5" />
            <path d="M158 146 l-3 5 h4 l-3 5" />
          </g>
        </>
      )}
    </svg>
  );
}
