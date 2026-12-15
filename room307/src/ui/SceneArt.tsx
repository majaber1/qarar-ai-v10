"use client";
/**
 * Layered SVG scene art for each location type. Drawn in a single noir palette
 * with one warm practical light source, rain on glass, and depth fog. Designed
 * to be replaced by painted plates or real-time 3D (see ARCHITECTURE.md §3D).
 */
export function SceneArt({ scene }: { scene: string }) {
  return (
    <svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" className="scene-art" aria-hidden>
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2219" />
          <stop offset="1" stopColor="#0e0c0a" />
        </linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1510" />
          <stop offset="1" stopColor="#060504" />
        </linearGradient>
        <radialGradient id="lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffcf7a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="window" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d2a3a" />
          <stop offset="1" stopColor="#0a1018" />
        </linearGradient>
        <linearGradient id="cold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fa7c9" stopOpacity="0.25" />
          <stop offset="1" stopColor="#7fa7c9" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1000" height="560" fill="url(#wall)" />
      {scene === "suite" && (
        <g>
          <rect y="400" width="1000" height="160" fill="url(#floor)" />
          <rect x="420" y="70" width="190" height="230" fill="url(#window)" stroke="#3b2f22" strokeWidth="10" />
          <g className="rain-streaks" stroke="#9cb6d0" strokeOpacity="0.35" strokeWidth="1.5">
            {Array.from({ length: 22 }).map((_, i) => <line key={i} x1={430 + i * 8} y1={80 + (i * 37) % 120} x2={426 + i * 8} y2={110 + (i * 37) % 120} />)}
          </g>
          <rect x="400" y="60" width="30" height="300" fill="#4a1f1c" />
          <rect x="600" y="60" width="30" height="300" fill="#4a1f1c" />
          {/* bed */}
          <rect x="380" y="330" width="300" height="90" rx="8" fill="#d8cfbd" opacity="0.85" />
          <rect x="370" y="300" width="320" height="40" rx="6" fill="#3a2c20" />
          {/* desk */}
          <rect x="140" y="300" width="200" height="16" fill="#4b3725" />
          <rect x="150" y="316" width="12" height="100" fill="#2e2217" /><rect x="318" y="316" width="12" height="100" fill="#2e2217" />
          <rect x="250" y="262" width="10" height="38" fill="#111" /><rect x="262" y="270" width="40" height="30" fill="#2b2b2b" />
          <circle cx="190" cy="250" r="60" fill="url(#lamp)" className="flicker" />
          <path d="M180 300 L190 262 L200 300 Z" fill="#c9a24c" />
          {/* bathroom door with light */}
          <rect x="730" y="150" width="120" height="260" fill="#0b0906" stroke="#3b2f22" strokeWidth="8" />
          <rect x="738" y="158" width="104" height="244" fill="#c7d7e0" opacity="0.18" />
          {/* sofa */}
          <rect x="560" y="420" width="190" height="60" rx="14" fill="#5a2a24" />
          {/* door */}
          <rect x="880" y="110" width="100" height="300" fill="#2a1f16" stroke="#4b3725" strokeWidth="6" />
          <circle cx="895" cy="260" r="6" fill="#c9a24c" />
          <rect x="60" y="430" width="90" height="60" rx="6" fill="#3d2a1b" />
        </g>
      )}
      {scene === "corridor" && (
        <g>
          <path d="M0 560 L420 300 L580 300 L1000 560 Z" fill="#3b1414" />
          <path d="M0 0 L420 220 L580 220 L1000 0 Z" fill="#0a0807" />
          <path d="M0 0 L420 220 L420 300 L0 560 Z" fill="#241c14" />
          <path d="M1000 0 L580 220 L580 300 L1000 560 Z" fill="#1c160f" />
          <rect x="420" y="220" width="160" height="80" fill="#c7d7e0" opacity="0.15" />
          {[120, 260, 360].map((x, i) => (
            <g key={i}>
              <rect x={x} y={150 + i * 40} width={60 - i * 14} height={260 - i * 90} fill="#120d09" stroke="#4b3725" strokeWidth="3" transform={`skewY(${18 - i * 4})`} />
              <circle cx={x + 70 - i * 10} cy={140 + i * 30} r={50 - i * 12} fill="url(#lamp)" className="flicker" />
            </g>
          ))}
          <rect x="740" y="330" width="120" height="110" fill="#5d5a52" />
          <rect x="750" y="300" width="100" height="40" fill="#d8d2c4" opacity="0.6" />
          <rect x="930" y="170" width="50" height="300" fill="#2e2a22" />
          <rect x="370" y="330" width="22" height="50" rx="6" fill="#8b1e1e" />
          <rect x="160" y="96" width="34" height="18" fill="#222" /><circle cx="186" cy="105" r="3" fill="#3f6" />
        </g>
      )}
      {scene === "lobby" && (
        <g>
          <rect y="380" width="1000" height="180" fill="#120e0a" />
          <path d="M0 380 L1000 380" stroke="#c9a24c" strokeOpacity="0.4" strokeWidth="3" />
          <rect x="120" y="300" width="560" height="100" fill="#3a2a1b" stroke="#c9a24c" strokeOpacity="0.6" strokeWidth="3" />
          <rect x="120" y="292" width="560" height="12" fill="#c9a24c" opacity="0.5" />
          <rect x="720" y="120" width="230" height="270" fill="#0d1116" stroke="#3b2f22" strokeWidth="6" />
          <rect x="740" y="150" width="90" height="60" fill="#1d4a3a" opacity="0.7" /><rect x="840" y="150" width="90" height="60" fill="#1d3a4a" opacity="0.7" />
          <rect x="740" y="220" width="90" height="60" fill="#2a3a1d" opacity="0.5" />
          <rect x="560" y="140" width="110" height="140" fill="#2b2b2b" stroke="#555" />
          {Array.from({ length: 12 }).map((_, i) => <rect key={i} x={572 + (i % 4) * 24} y={154 + Math.floor(i / 4) * 40} width="14" height="26" fill="#c9a24c" opacity="0.5" />)}
          <circle cx="300" cy="120" r="140" fill="url(#lamp)" className="flicker" />
          <path d="M300 0 L300 70" stroke="#c9a24c" strokeWidth="2" />
          <circle cx="300" cy="80" r="16" fill="#ffcf7a" opacity="0.6" />
          <rect x="860" y="420" width="120" height="120" fill="#251c12" />
        </g>
      )}
      {scene === "garage" && (
        <g>
          <rect width="1000" height="560" fill="#14161a" />
          <rect y="360" width="1000" height="200" fill="#0b0c0e" />
          {[100, 330, 560].map((x) => <rect key={x} x={x} y="60" width="50" height="320" fill="#24272c" />)}
          <path d="M700 360 L1000 140 L1000 360 Z" fill="#1d2025" />
          <rect x="420" y="220" width="160" height="140" fill="#0c0e10" stroke="#555" />
          <rect x="430" y="232" width="140" height="70" fill="#ffcf7a" opacity="0.25" className="flicker" />
          <rect x="590" y="300" width="200" height="10" fill="#c9a24c" />
          <rect x="590" y="300" width="20" height="10" fill="#8b1e1e" /><rect x="630" y="300" width="20" height="10" fill="#8b1e1e" /><rect x="670" y="300" width="20" height="10" fill="#8b1e1e" />
          <rect width="1000" height="560" fill="url(#cold)" />
        </g>
      )}
      {scene === "lockers" && (
        <g>
          <rect width="1000" height="560" fill="#1a1d1f" />
          {Array.from({ length: 14 }).map((_, i) => (
            <g key={i}>
              <rect x={40 + i * 66} y="90" width="60" height="330" fill={i === 7 ? "#3a3f44" : "#2b3034"} stroke="#111" strokeWidth="3" />
              <rect x={50 + i * 66} y="110" width="40" height="4" fill="#111" /><rect x={50 + i * 66} y="120" width="40" height="4" fill="#111" />
              <rect x={86 + i * 66} y="250" width="5" height="20" fill="#888" />
            </g>
          ))}
          <rect x="120" y="440" width="760" height="24" fill="#4b3725" />
          <rect x="0" y="20" width="1000" height="10" fill="#e8f0f5" opacity="0.5" className="flicker" />
          <rect width="1000" height="560" fill="url(#cold)" />
        </g>
      )}
      {scene === "guestroom" && (
        <g>
          <rect y="420" width="1000" height="140" fill="url(#floor)" />
          {Array.from({ length: 24 }).map((_, i) => (
            <rect key={i} x={220 + (i % 8) * 70} y={70 + Math.floor(i / 8) * 90} width="56" height="72" fill="#e8e2d0" opacity={0.55 + (i % 3) * 0.12} transform={`rotate(${(i % 5) - 2} ${248 + (i % 8) * 70} ${106 + Math.floor(i / 8) * 90})`} />
          ))}
          <path d="M260 110 L520 200 L700 140 L430 290" stroke="#8b1e1e" strokeWidth="2" fill="none" />
          <rect x="300" y="380" width="380" height="20" fill="#4b3725" />
          <rect x="420" y="340" width="120" height="40" fill="#222" /><rect x="425" y="345" width="110" height="30" fill="#5a7fa0" opacity="0.4" />
          <circle cx="700" cy="330" r="90" fill="url(#lamp)" className="flicker" />
        </g>
      )}
      <rect width="1000" height="560" fill="url(#cold)" opacity="0.4" />
    </svg>
  );
}
