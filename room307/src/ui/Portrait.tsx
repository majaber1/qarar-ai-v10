"use client";
/**
 * Procedural noir portrait. Characters are drawn from a PortraitSpec with a
 * single overhead key light, so every face shares the interrogation-room look.
 * Mood drives brows, mouth, eye-line and micro-animations (blink, tremor, glance).
 * Swappable for painted art / 2D rigs / 3D avatars later (see ARCHITECTURE.md).
 */
import { useId } from "react";
import type { Mood, PortraitSpec } from "@/engine/types";

interface Props {
  spec: PortraitSpec;
  mood?: Mood;
  tell?: boolean;
  speaking?: boolean;
  size?: number;
  label?: string;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

export function Portrait({ spec, mood = "calm", tell = false, speaking = false, size = 280, label }: Props) {
  const uid = useId().replace(/:/g, "");
  const skin = spec.skin;
  const older = spec.age === "older";
  const broad = spec.build === "broad";
  const headW = broad ? 66 : spec.build === "slim" ? 58 : 62;
  const browTilt = mood === "agitated" || mood === "hostile" ? 7 : mood === "nervous" || mood === "breaking" ? -7 : mood === "relieved" ? -3 : 0;
  const mouth =
    mood === "hostile" || mood === "agitated" ? "M132 250 Q150 244 168 250" :
    mood === "breaking" ? "M134 252 Q150 246 166 254" :
    mood === "relieved" ? "M134 248 Q150 256 166 248" :
    mood === "nervous" ? "M136 250 Q150 252 164 249" :
    "M135 249 Q150 252 165 249";

  return (
    <svg
      viewBox="0 0 300 380"
      width={size}
      height={(size * 380) / 300}
      className={`portrait portrait--${mood}${tell ? " portrait--tell" : ""}${speaking ? " portrait--speaking" : ""}`}
      role="img"
      aria-label={label}
    >
      <defs>
        <radialGradient id={`bg${uid}`} cx="50%" cy="18%" r="85%">
          <stop offset="0%" stopColor="#3a3226" />
          <stop offset="55%" stopColor="#15130f" />
          <stop offset="100%" stopColor="#050505" />
        </radialGradient>
        <linearGradient id={`skin${uid}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor={shade(skin, 38)} />
          <stop offset="55%" stopColor={skin} />
          <stop offset="100%" stopColor={shade(skin, -70)} />
        </linearGradient>
        <linearGradient id={`cloth${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={shade(spec.clothing, 25)} />
          <stop offset="100%" stopColor={shade(spec.clothing, -60)} />
        </linearGradient>
        <linearGradient id={`hair${uid}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor={shade(spec.hair, 45)} />
          <stop offset="100%" stopColor={shade(spec.hair, -30)} />
        </linearGradient>
        <radialGradient id={`light${uid}`} cx="45%" cy="0%" r="90%">
          <stop offset="0%" stopColor="#ffd98a" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`shadow${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#000" stopOpacity="0" />
          <stop offset="60%" stopColor="#000" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.55" />
        </linearGradient>
        <filter id={`grain${uid}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.18 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
      </defs>

      <rect width="300" height="380" fill={`url(#bg${uid})`} />

      <g className="portrait__body">
        {/* shoulders */}
        <path d={`M${broad ? 20 : 34} 380 Q${broad ? 36 : 46} 300 110 286 L190 286 Q${broad ? 264 : 254} 300 ${broad ? 280 : 266} 380 Z`} fill={`url(#cloth${uid})`} />
        {spec.collar === "suit" || spec.collar === "blazer" ? (
          <>
            <path d="M118 288 L150 350 L182 288 L170 286 L150 330 L130 286 Z" fill={spec.collar === "suit" ? "#e8e2d6" : "#d9d2c4"} />
            <path d="M144 300 L150 352 L156 300 L150 294 Z" fill={spec.accent} />
            <path d="M110 288 L150 380 L100 380 Z M190 288 L150 380 L200 380 Z" fill={shade(spec.clothing, -25)} opacity="0.85" />
          </>
        ) : spec.collar === "labcoat" ? (
          <>
            <path d="M34 380 Q46 300 110 286 L150 380 Z M266 380 Q254 300 190 286 L150 380 Z" fill="#d8d6cf" />
            <path d="M124 288 L150 340 L176 288 Z" fill={spec.clothing} />
          </>
        ) : spec.collar === "turtleneck" ? (
          <path d="M120 270 Q150 300 180 270 L184 296 Q150 312 116 296 Z" fill={shade(spec.clothing, 10)} />
        ) : spec.collar === "uniform" ? (
          <>
            <path d="M120 288 L150 330 L180 288 Z" fill="#e7e1d4" />
            <rect x="196" y="318" width="30" height="8" rx="2" fill={spec.accent} />
          </>
        ) : spec.collar === "coat" ? (
          <path d="M104 290 L150 372 L120 380 L80 330 Z M196 290 L150 372 L180 380 L220 330 Z" fill={shade(spec.clothing, 18)} />
        ) : spec.collar === "dress" ? (
          <path d="M112 290 Q150 330 188 290" stroke={spec.accent} strokeWidth="3" fill="none" />
        ) : (
          <path d="M122 288 L150 322 L178 288" stroke="#e6e0d3" strokeWidth="6" fill="none" />
        )}
      </g>

      <g className="portrait__head">
        {/* neck */}
        <path d="M128 240 L128 290 Q150 300 172 290 L172 240 Z" fill={shade(skin, -45)} />
        {spec.hairStyle === "hijab" && (
          <path d={`M${150 - headW - 14} 190 Q${150 - headW - 10} 70 150 62 Q${150 + headW + 10} 70 ${150 + headW + 14} 190 Q${150 + headW + 18} 280 200 300 L100 300 Q${150 - headW - 18} 280 ${150 - headW - 14} 190 Z`} fill={`url(#hair${uid})`} />
        )}
        {spec.hairStyle === "long" && (
          <path d={`M${150 - headW - 10} 150 Q${150 - headW - 22} 260 ${150 - headW - 4} 300 L${150 + headW + 4} 300 Q${150 + headW + 22} 260 ${150 + headW + 10} 150 Z`} fill={`url(#hair${uid})`} />
        )}
        {/* face */}
        <ellipse cx="150" cy="185" rx={headW} ry={broad ? 84 : 82} fill={`url(#skin${uid})`} />
        {/* ears */}
        {spec.hairStyle !== "hijab" && (
          <>
            <ellipse cx={150 - headW + 2} cy="192" rx="9" ry="16" fill={shade(skin, -20)} />
            <ellipse cx={150 + headW - 2} cy="192" rx="9" ry="16" fill={shade(skin, -55)} />
            {spec.feature === "earrings" && (
              <>
                <circle cx={150 - headW + 2} cy="212" r="4" fill="#d8b25a" />
                <circle cx={150 + headW - 2} cy="212" r="4" fill="#a88a40" />
              </>
            )}
          </>
        )}
        {/* hijab front band */}
        {spec.hairStyle === "hijab" && <path d={`M${150 - headW + 4} 150 Q150 96 ${150 + headW - 4} 150 Q150 118 ${150 - headW + 4} 150 Z`} fill={shade(spec.hair, 15)} />}

        {/* hair */}
        {spec.hairStyle === "short" && <path d={`M${150 - headW} 170 Q${150 - headW - 4} 100 150 98 Q${150 + headW + 4} 100 ${150 + headW} 170 Q${150 + headW - 8} 128 150 126 Q${150 - headW + 8} 128 ${150 - headW} 170 Z`} fill={`url(#hair${uid})`} />}
        {spec.hairStyle === "grey-short" && <path d={`M${150 - headW} 168 Q${150 - headW - 2} 104 150 100 Q${150 + headW + 2} 104 ${150 + headW} 168 Q${150 + headW - 10} 132 150 134 Q${150 - headW + 10} 132 ${150 - headW} 168 Z`} fill={`url(#hair${uid})`} />}
        {spec.hairStyle === "slick" && <path d={`M${150 - headW + 2} 160 Q${150 - headW} 96 156 96 Q${150 + headW + 6} 102 ${150 + headW - 2} 160 Q${150 + headW - 14} 120 150 118 Q${150 - headW + 18} 118 ${150 - headW + 2} 160 Z`} fill={`url(#hair${uid})`} />}
        {spec.hairStyle === "curly" && (
          <g fill={`url(#hair${uid})`}>
            {Array.from({ length: 11 }).map((_, i) => (
              <circle key={i} cx={150 - headW + 6 + i * ((headW * 2 - 12) / 10)} cy={118 + Math.abs(5 - i) * 5} r="17" />
            ))}
          </g>
        )}
        {spec.hairStyle === "long" && <path d={`M${150 - headW - 4} 190 Q${150 - headW - 6} 98 150 96 Q${150 + headW + 6} 98 ${150 + headW + 4} 190 Q${150 + headW - 6} 140 160 126 Q${150 - headW + 6} 130 ${150 - headW - 4} 190 Z`} fill={`url(#hair${uid})`} />}
        {spec.hairStyle === "bun" && (
          <>
            <circle cx="150" cy="94" r="22" fill={`url(#hair${uid})`} />
            <path d={`M${150 - headW} 168 Q${150 - headW - 2} 104 150 102 Q${150 + headW + 2} 104 ${150 + headW} 168 Q${150 + headW - 10} 128 150 126 Q${150 - headW + 10} 128 ${150 - headW} 168 Z`} fill={`url(#hair${uid})`} />
          </>
        )}

        {/* brows */}
        <g className="portrait__brows" stroke={shade(spec.hair === "#d9d6cf" ? "#6a6a6a" : spec.hair, -10)} strokeWidth="5" strokeLinecap="round">
          <line x1="118" y1={168 - browTilt / 2} x2="140" y2={166 + browTilt / 2} />
          <line x1="160" y1={166 + browTilt / 2} x2="182" y2={168 - browTilt / 2} />
        </g>

        {/* eyes */}
        <g className="portrait__eyes">
          <g className="portrait__eye">
            <ellipse cx="129" cy="184" rx="10" ry="5.5" fill="#e9e3d6" />
            <circle className="portrait__iris" cx="129" cy="184" r="4.2" fill={spec.eyes} />
            <circle className="portrait__iris" cx="129" cy="184" r="1.8" fill="#000" />
          </g>
          <g className="portrait__eye">
            <ellipse cx="171" cy="184" rx="10" ry="5.5" fill="#cfc8ba" />
            <circle className="portrait__iris" cx="171" cy="184" r="4.2" fill={spec.eyes} />
            <circle className="portrait__iris" cx="171" cy="184" r="1.8" fill="#000" />
          </g>
          <g className="portrait__lids" fill={shade(skin, -10)}>
            <rect x="117" y="176" width="24" height="9" />
            <rect x="159" y="176" width="24" height="9" />
          </g>
        </g>
        {older && <path d="M116 196 Q129 202 140 196 M160 196 Q171 202 184 196 M124 226 Q130 240 134 246 M176 226 Q170 240 166 246" stroke={shade(skin, -50)} strokeWidth="1.4" fill="none" opacity="0.7" />}
        {spec.glasses && (
          <g stroke="#1a1712" strokeWidth="3" fill="rgba(200,220,255,0.07)">
            <rect x="113" y="172" width="32" height="24" rx="6" />
            <rect x="155" y="172" width="32" height="24" rx="6" />
            <line x1="145" y1="182" x2="155" y2="182" />
          </g>
        )}
        {/* nose */}
        <path d="M150 190 Q146 214 141 222 Q150 228 158 222" stroke={shade(skin, -60)} strokeWidth="2" fill="none" opacity="0.8" />
        {spec.feature === "mole" && <circle cx="170" cy="230" r="2" fill={shade(skin, -90)} />}
        {spec.feature === "scar" && <path d="M178 160 L186 196" stroke={shade(skin, -40)} strokeWidth="2" />}
        {spec.feature === "freckles" && (
          <g fill={shade(skin, -45)} opacity="0.6">
            {[[132, 206], [138, 210], [126, 210], [164, 208], [170, 204], [176, 210]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.3" />)}
          </g>
        )}
        {/* beard */}
        {spec.beard === "full" && <path d={`M${150 - headW + 6} 200 Q${150 - headW + 10} 270 150 272 Q${150 + headW - 10} 270 ${150 + headW - 6} 200 Q170 238 150 236 Q130 238 ${150 - headW + 6} 200 Z`} fill={`url(#hair${uid})`} />}
        {spec.beard === "stubble" && <path d={`M${150 - headW + 8} 206 Q${150 - headW + 14} 268 150 268 Q${150 + headW - 14} 268 ${150 + headW - 8} 206 Q170 236 150 234 Q130 236 ${150 - headW + 8} 206 Z`} fill={spec.hair} opacity="0.35" />}
        {spec.beard === "goatee" && <path d="M136 256 Q150 276 164 256 Q150 262 136 256 Z" fill={`url(#hair${uid})`} />}
        {(spec.beard === "moustache" || spec.beard === "goatee") && <path d="M132 240 Q150 232 168 240 Q150 238 132 240 Z" fill={`url(#hair${uid})`} />}
        {/* mouth */}
        <path className="portrait__mouth" d={mouth} stroke={shade(skin, -85)} strokeWidth="3" strokeLinecap="round" fill="none" />
        {/* sweat */}
        {(mood === "breaking" || mood === "agitated") && <path className="portrait__sweat" d="M186 150 Q190 160 186 166 Q182 160 186 150 Z" fill="#cfe3ff" opacity="0.7" />}
      </g>

      <rect width="300" height="380" fill={`url(#shadow${uid})`} />
      <rect width="300" height="380" fill={`url(#light${uid})`} />
      <rect width="300" height="380" filter={`url(#grain${uid})`} opacity="0.9" />
    </svg>
  );
}
