import React, { useEffect, useRef } from 'react';
import { SeasonalBackgroundConfig, SeasonThemeId, VisualEffectId } from '../types';
import { resolveDirectImageUrl } from '../utils/imageUrl';

interface BackgroundEffectsProps {
  config?: SeasonalBackgroundConfig;
  previewMode?: boolean;
}

interface Particle {
  effect: VisualEffectId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rotation: number;
  vRot: number;
  color: string;
  phase: number;
  life?: number;
  maxLife?: number;
  variant?: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  targetY: number;
  vy: number;
  color: string;
}

const CONFETTI_COLORS = ['#fbbf24', '#ef4444', '#3b82f6', '#10b981', '#ec4899', '#a855f7', '#06b6d4'];
const LEAF_COLORS = ['#ea580c', '#d97706', '#dc2626', '#ca8a04', '#b45309'];
const HEART_COLORS = ['#f43f5e', '#ec4899', '#fb7185', '#e11d48'];
const FIREWORK_COLORS = ['#fbbf24', '#38bdf8', '#f472b6', '#4ade80', '#c084fc', '#fb7185'];

const drawSnowflake = (ctx: CanvasRenderingContext2D, r: number) => {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((Math.PI / 3) * i);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    // Side crystalline branches
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.28, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.28, -r * 0.78);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
};

const drawDetailedLeaf = (ctx: CanvasRenderingContext2D, s: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(s * 0.7, -s * 0.65, s * 0.85, s * 0.2, 0, s * 0.9);
  ctx.bezierCurveTo(-s * 0.85, s * 0.2, -s * 0.7, -s * 0.65, 0, -s);
  ctx.fill();

  // Stem & veins
  ctx.strokeStyle = 'rgba(255,235,205,0.45)';
  ctx.lineWidth = Math.max(0.8, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, s * 1.15);
  ctx.lineTo(0, -s * 0.75);
  ctx.moveTo(0, 0);
  ctx.lineTo(s * 0.35, -s * 0.28);
  ctx.moveTo(0, 0.25 * s);
  ctx.lineTo(-s * 0.35, -s * 0.05);
  ctx.stroke();
};

const ChristmasLightsGarland: React.FC<{ previewMode: boolean }> = ({ previewMode }) => {
  const bulbCount = previewMode ? 14 : 26;
  const vbW = previewMode ? 700 : 1440;
  const vbH = previewMode ? 52 : 66;
  const colors = [
    { main: '#ff3b4e', glow: 'rgba(255, 59, 78, 0.85)', core: '#ffd1d6' },
    { main: '#22e568', glow: 'rgba(34, 229, 104, 0.85)', core: '#d4ffe3' },
    { main: '#ffd52e', glow: 'rgba(255, 213, 46, 0.9)', core: '#fff9d6' },
    { main: '#38bdf8', glow: 'rgba(56, 189, 248, 0.85)', core: '#dcf4ff' },
    { main: '#e879f9', glow: 'rgba(232, 121, 249, 0.85)', core: '#fae4ff' },
  ];

  // Build draped cable curve points
  const segments = Math.ceil(bulbCount / 2);
  const segWidth = vbW / segments;
  let cablePath = `M 0 6`;
  for (let s = 0; s < segments; s++) {
    const xStart = s * segWidth;
    const xEnd = (s + 1) * segWidth;
    const xMid = (xStart + xEnd) / 2;
    cablePath += ` Q ${xMid} 24, ${xEnd} 6`;
  }

  return (
    <div
      className={`${previewMode ? 'absolute top-0 left-0 right-0' : 'fixed top-0 left-0 right-0'} pointer-events-none z-[45] overflow-hidden`}
      aria-hidden="true"
    >
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        preserveAspectRatio="none"
        className="w-full h-11 sm:h-14 md:h-16 block"
      >
        <defs>
          <filter id={`bulbGlow-${previewMode ? 'p' : 'f'}`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id={`socketGold-${previewMode ? 'p' : 'f'}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#78350f" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
        </defs>

        {/* Draped dark pine garland cable */}
        <path
          d={cablePath}
          fill="none"
          stroke="#14532d"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d={cablePath}
          fill="none"
          stroke="#052e16"
          strokeWidth="2"
          strokeDasharray="6 4"
        />

        {Array.from({ length: bulbCount }).map((_, idx) => {
          const t = (idx + 0.5) / bulbCount;
          const x = t * vbW;
          const localT = (t * segments) % 1;
          const cableY = 6 + 4 * 9 * localT * (1 - localT);
          const palette = colors[idx % colors.length];
          const dur = `${1.4 + (idx % 4) * 0.4}s`;
          const delay = `${(idx % 5) * 0.3}s`;

          return (
            <g key={idx} transform={`translate(${x}, ${cableY})`}>
              {/* Brass socket */}
              <rect
                x="-3.5"
                y="0"
                width="7"
                height="6.5"
                rx="1.5"
                fill={`url(#socketGold-${previewMode ? 'p' : 'f'})`}
              />
              {/* Ambient halo */}
              <circle
                cx="0"
                cy="15"
                r="14"
                fill={palette.glow}
                opacity="0.35"
                style={{
                  animation: `bulbTwinkle ${dur} ease-in-out ${delay} infinite alternate`,
                }}
              />
              {/* Teardrop glass bulb */}
              <path
                d="M -4 6.5 C -6.5 11, -5.5 21, 0 23.5 C 5.5 21, 6.5 11, 4 6.5 Z"
                fill={palette.main}
                filter={`url(#bulbGlow-${previewMode ? 'p' : 'f'})`}
                style={{
                  animation: `bulbTwinkle ${dur} ease-in-out ${delay} infinite alternate`,
                }}
              />
              {/* Glowing core & glass highlight */}
              <ellipse cx="0" cy="14" rx="2" ry="4" fill={palette.core} opacity="0.9" />
              <path
                d="M -2.5 9.5 Q -3 13, -2 16"
                fill="none"
                stroke="rgba(255,255,255,0.75)"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// High-detail 3D vector hanging Christmas Bambalinas & Seasonal Ornaments
const SeasonalOrnamentsOverlay: React.FC<{ season?: SeasonThemeId; previewMode: boolean }> = ({
  season = 'christmas',
  previewMode,
}) => {
  const posClass = previewMode ? 'absolute inset-0' : 'fixed inset-0';
  const scaleClass = previewMode ? 'scale-[0.72] sm:scale-[0.82]' : 'scale-75 sm:scale-95 md:scale-100';

  if (season === 'christmas' || season === 'default' || season === 'custom') {
    const bambalinas = [
      { left: '4%', height: 78, size: 54, gradId: 'bambRed', c1: '#ff6b6b', c2: '#dc2626', c3: '#7f1d1d', delay: '0s', pattern: 'snowflake' },
      { left: '12%', height: 112, size: 46, gradId: 'bambGold', c1: '#fef08a', c2: '#eab308', c3: '#854d0e', delay: '0.6s', pattern: 'band' },
      { right: '12%', height: 108, size: 48, gradId: 'bambGreen', c1: '#6ee7b7', c2: '#059669', c3: '#064e3b', delay: '0.35s', pattern: 'band' },
      { right: '4%', height: 74, size: 56, gradId: 'bambRuby', c1: '#fda4af', c2: '#e11d48', c3: '#881337', delay: '0.9s', pattern: 'snowflake' },
    ];

    return (
      <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
        {/* Top-left & top-right pine & holly corner accents */}
        <svg className="absolute -top-2 -left-2 w-32 h-24 sm:w-44 sm:h-32 opacity-90 drop-shadow-xl" viewBox="0 0 180 120">
          <path d="M0,0 Q55,15 110,8 Q70,35 15,38 Z" fill="#14532d" />
          <path d="M0,0 Q35,45 78,68 Q35,62 5,32 Z" fill="#166534" />
          <path d="M22,12 Q78,26 135,14" stroke="#22c55e" strokeWidth="2.2" fill="none" opacity="0.55" />
          <circle cx="38" cy="24" r="6" fill="#dc2626" />
          <circle cx="48" cy="30" r="5.5" fill="#ef4444" />
          <circle cx="35" cy="35" r="5" fill="#b91c1c" />
          <circle cx="36" cy="22" r="1.8" fill="#fecaca" />
          <circle cx="46" cy="28" r="1.5" fill="#fecaca" />
        </svg>

        <svg className="absolute -top-2 -right-2 w-32 h-24 sm:w-44 sm:h-32 opacity-90 drop-shadow-xl scale-x-[-1]" viewBox="0 0 180 120">
          <path d="M0,0 Q55,15 110,8 Q70,35 15,38 Z" fill="#14532d" />
          <path d="M0,0 Q35,45 78,68 Q35,62 5,32 Z" fill="#166534" />
          <path d="M22,12 Q78,26 135,14" stroke="#22c55e" strokeWidth="2.2" fill="none" opacity="0.55" />
          <circle cx="38" cy="24" r="6" fill="#dc2626" />
          <circle cx="48" cy="30" r="5.5" fill="#ef4444" />
          <circle cx="35" cy="35" r="5" fill="#b91c1c" />
          <circle cx="36" cy="22" r="1.8" fill="#fecaca" />
        </svg>

        {/* Hanging 3D Bambalinas */}
        {bambalinas.map((b, i) => (
          <div
            key={i}
            style={{
              left: b.left,
              right: b.right,
              top: 0,
              transformOrigin: 'top center',
              animation: `ornamentSway ${4.4 + i * 0.4}s ease-in-out ${b.delay} infinite alternate`,
            }}
            className={`absolute flex flex-col items-center ${scaleClass} origin-top ${i === 1 || i === 2 ? 'hidden sm:flex' : 'flex'}`}
          >
            <svg
              width={b.size + 16}
              height={b.height + b.size + 14}
              viewBox={`0 0 ${b.size + 16} ${b.height + b.size + 14}`}
              className="drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)]"
            >
              <defs>
                <radialGradient id={b.gradId} cx="34%" cy="30%" r="70%">
                  <stop offset="0%" stopColor={b.c1} />
                  <stop offset="48%" stopColor={b.c2} />
                  <stop offset="100%" stopColor={b.c3} />
                </radialGradient>
                <linearGradient id={`cap-${i}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#b45309" />
                  <stop offset="50%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
              </defs>
              {/* Golden hanging cord */}
              <line
                x1={(b.size + 16) / 2}
                y1="0"
                x2={(b.size + 16) / 2}
                y2={b.height - 6}
                stroke="#fde047"
                strokeWidth="1.6"
                strokeOpacity="0.85"
              />
              {/* Ring + ornate golden crown cap */}
              <circle
                cx={(b.size + 16) / 2}
                cy={b.height - 6}
                r="4"
                fill="none"
                stroke="#fde047"
                strokeWidth="1.8"
              />
              <rect
                x={(b.size + 16) / 2 - 7}
                y={b.height - 3}
                width="14"
                height="9"
                rx="2"
                fill={`url(#cap-${i})`}
              />
              {/* Decorative golden bow */}
              <path
                d={`M ${(b.size + 16) / 2} ${b.height + 2} Q ${(b.size + 16) / 2 - 11} ${b.height - 5} ${(b.size + 16) / 2 - 12} ${b.height + 4} Q ${(b.size + 16) / 2 - 6} ${b.height + 6} ${(b.size + 16) / 2} ${b.height + 2}`}
                fill="#facc15"
              />
              <path
                d={`M ${(b.size + 16) / 2} ${b.height + 2} Q ${(b.size + 16) / 2 + 11} ${b.height - 5} ${(b.size + 16) / 2 + 12} ${b.height + 4} Q ${(b.size + 16) / 2 + 6} ${b.height + 6} ${(b.size + 16) / 2} ${b.height + 2}`}
                fill="#eab308"
              />

              {/* Main 3D glass sphere */}
              <circle
                cx={(b.size + 16) / 2}
                cy={b.height + b.size / 2 + 5}
                r={b.size / 2}
                fill={`url(#${b.gradId})`}
              />

              {/* Painted motif on sphere */}
              {b.pattern === 'band' ? (
                <path
                  d={`M ${(b.size + 16) / 2 - b.size / 2 + 2} ${b.height + b.size / 2 + 5} Q ${(b.size + 16) / 2} ${b.height + b.size / 2 + 15}, ${(b.size + 16) / 2 + b.size / 2 - 2} ${b.height + b.size / 2 + 5}`}
                  fill="none"
                  stroke="rgba(254, 240, 138, 0.75)"
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                />
              ) : (
                <g
                  transform={`translate(${(b.size + 16) / 2}, ${b.height + b.size / 2 + 6})`}
                  stroke="rgba(255,255,255,0.6)"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                >
                  <line x1="0" y1="-9" x2="0" y2="9" />
                  <line x1="-8" y1="-4.5" x2="8" y2="4.5" />
                  <line x1="8" y1="-4.5" x2="-8" y2="4.5" />
                </g>
              )}

              {/* Crisp specular highlight */}
              <ellipse
                cx={(b.size + 16) / 2 - b.size * 0.17}
                cy={b.height + b.size * 0.34 + 5}
                rx={b.size * 0.14}
                ry={b.size * 0.08}
                transform={`rotate(-30 ${(b.size + 16) / 2 - b.size * 0.17} ${b.height + b.size * 0.34 + 5})`}
                fill="rgba(255,255,255,0.65)"
              />
            </svg>
          </div>
        ))}
      </div>
    );
  }

  if (season === 'new_year') {
    const items = [
      { left: '5%', h: 72, color1: '#fef08a', color2: '#d97706', delay: '0s', type: 'star' },
      { left: '14%', h: 104, color1: '#e2e8f0', color2: '#64748b', delay: '0.5s', type: 'disco' },
      { right: '14%', h: 100, color1: '#fde047', color2: '#ca8a04', delay: '0.8s', type: 'disco' },
      { right: '5%', h: 70, color1: '#fef08a', color2: '#eab308', delay: '0.25s', type: 'star' },
    ];
    return (
      <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
        {items.map((it, idx) => (
          <div
            key={idx}
            style={{
              left: it.left,
              right: it.right,
              top: 0,
              transformOrigin: 'top center',
              animation: `ornamentSway ${4.2 + idx * 0.35}s ease-in-out ${it.delay} infinite alternate`,
            }}
            className={`absolute ${scaleClass} origin-top ${idx === 1 || idx === 2 ? 'hidden sm:block' : 'block'}`}
          >
            <svg width="64" height={it.h + 64} viewBox={`0 0 64 ${it.h + 64}`} className="drop-shadow-[0_10px_20px_rgba(250,204,21,0.35)]">
              <defs>
                <radialGradient id={`ny-${idx}`} cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="35%" stopColor={it.color1} />
                  <stop offset="100%" stopColor={it.color2} />
                </radialGradient>
              </defs>
              <line x1="32" y1="0" x2="32" y2={it.h} stroke="#fde047" strokeWidth="1.5" strokeOpacity="0.85" />
              {it.type === 'disco' ? (
                <g transform={`translate(32, ${it.h + 24})`}>
                  <circle r="22" fill={`url(#ny-${idx})`} />
                  <ellipse cx="0" cy="0" rx="22" ry="8" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
                  <ellipse cx="0" cy="0" rx="9" ry="22" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
                  <line x1="-22" y1="0" x2="22" y2="0" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
                </g>
              ) : (
                <path
                  d={`M 32 ${it.h} L 38 ${it.h + 15} L 54 ${it.h + 17} L 42 ${it.h + 27} L 45 ${it.h + 43} L 32 ${it.h + 35} L 19 ${it.h + 43} L 22 ${it.h + 27} L 10 ${it.h + 17} L 26 ${it.h + 15} Z`}
                  fill={`url(#ny-${idx})`}
                />
              )}
            </svg>
          </div>
        ))}
      </div>
    );
  }

  if (season === 'valentine') {
    const hearts = [
      { left: '5%', h: 72, size: 48, c1: '#fda4af', c2: '#e11d48', delay: '0s' },
      { left: '14%', h: 108, size: 38, c1: '#f9a8d4', c2: '#db2777', delay: '0.6s' },
      { right: '14%', h: 102, size: 40, c1: '#fda4af', c2: '#be123c', delay: '0.3s' },
      { right: '5%', h: 74, size: 50, c1: '#f9a8d4', c2: '#e11d48', delay: '0.9s' },
    ];
    return (
      <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
        {hearts.map((h, i) => (
          <div
            key={i}
            style={{
              left: h.left,
              right: h.right,
              top: 0,
              transformOrigin: 'top center',
              animation: `ornamentSway ${4.5 + i * 0.4}s ease-in-out ${h.delay} infinite alternate`,
            }}
            className={`absolute ${scaleClass} origin-top ${i === 1 || i === 2 ? 'hidden sm:block' : 'block'}`}
          >
            <svg width="64" height={h.h + 60} viewBox={`0 0 64 ${h.h + 60}`} className="drop-shadow-[0_10px_20px_rgba(244,63,94,0.45)]">
              <defs>
                <radialGradient id={`val-${i}`} cx="35%" cy="30%" r="75%">
                  <stop offset="0%" stopColor={h.c1} />
                  <stop offset="60%" stopColor={h.c2} />
                  <stop offset="100%" stopColor="#881337" />
                </radialGradient>
              </defs>
              <line x1="32" y1="0" x2="32" y2={h.h + 6} stroke="#fbcfe8" strokeWidth="1.6" strokeOpacity="0.8" />
              <path
                d={`M 32 ${h.h + 15} C 20 ${h.h}, 6 ${h.h + 12}, 10 ${h.h + 27} C 14 ${h.h + 39}, 32 ${h.h + 50}, 32 ${h.h + 50} C 32 ${h.h + 50}, 50 ${h.h + 39}, 54 ${h.h + 27} C 58 ${h.h + 12}, 44 ${h.h}, 32 ${h.h + 15} Z`}
                fill={`url(#val-${i})`}
              />
              <ellipse cx="22" cy={h.h + 17} rx="4.5" ry="2.5" transform={`rotate(-25 22 ${h.h + 17})`} fill="rgba(255,255,255,0.55)" />
            </svg>
          </div>
        ))}
      </div>
    );
  }

  if (season === 'halloween') {
    return (
      <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
        {/* Corner Cobwebs */}
        <svg className="absolute top-0 left-0 w-32 h-32 sm:w-44 sm:h-44 opacity-45" viewBox="0 0 140 140">
          <path d="M0,0 L135,18 M0,0 L118,65 M0,0 L72,115 M0,0 L20,135" stroke="#e2e8f0" strokeWidth="1.2" />
          <path d="M35,5 Q28,28 5,35 M68,9 Q55,55 9,68 M102,14 Q82,82 14,102" fill="none" stroke="#cbd5e1" strokeWidth="1" />
        </svg>
        <svg className="absolute top-0 right-0 w-32 h-32 sm:w-44 sm:h-44 opacity-45 scale-x-[-1]" viewBox="0 0 140 140">
          <path d="M0,0 L135,18 M0,0 L118,65 M0,0 L72,115 M0,0 L20,135" stroke="#e2e8f0" strokeWidth="1.2" />
          <path d="M35,5 Q28,28 5,35 M68,9 Q55,55 9,68 M102,14 Q82,82 14,102" fill="none" stroke="#cbd5e1" strokeWidth="1" />
        </svg>
        {/* Hanging Jack-o'-lanterns */}
        {[
          { left: '5%', h: 74, delay: '0s' },
          { right: '5%', h: 82, delay: '0.7s' },
        ].map((p, idx) => (
          <div
            key={idx}
            style={{
              left: p.left,
              right: p.right,
              top: 0,
              transformOrigin: 'top center',
              animation: `ornamentSway ${4.6 + idx * 0.5}s ease-in-out ${p.delay} infinite alternate`,
            }}
            className={`absolute ${scaleClass} origin-top`}
          >
            <svg width="64" height={p.h + 56} viewBox={`0 0 64 ${p.h + 56}`} className="drop-shadow-[0_0_18px_rgba(249,115,22,0.6)]">
              <line x1="32" y1="0" x2="32" y2={p.h} stroke="#a855f7" strokeWidth="1.5" strokeOpacity="0.8" />
              <rect x="29" y={p.h - 2} width="6" height="8" rx="1.5" fill="#15803d" />
              <ellipse cx="32" cy={p.h + 24} rx="22" ry="18" fill="#ea580c" />
              <ellipse cx="32" cy={p.h + 24} rx="13" ry="18" fill="#f97316" />
              <polygon points={`22,${p.h + 18} 27,${p.h + 18} 24.5,${p.h + 13}`} fill="#fef08a" />
              <polygon points={`37,${p.h + 18} 42,${p.h + 18} 39.5,${p.h + 13}`} fill="#fef08a" />
              <path d={`M 20 ${p.h + 28} Q 32 ${p.h + 36} 44 ${p.h + 28} L 40 ${p.h + 33} L 24 ${p.h + 33} Z`} fill="#fef08a" />
            </svg>
          </div>
        ))}
      </div>
    );
  }

  if (season === 'carnival') {
    const partyGlobes = [
      { left: '4%', h: 70, c1: '#fde047', c2: '#ec4899', delay: '0s' },
      { left: '12%', h: 98, c1: '#67e8f9', c2: '#8b5cf6', delay: '0.5s' },
      { right: '12%', h: 96, c1: '#86efac', c2: '#eab308', delay: '0.3s' },
      { right: '4%', h: 72, c1: '#f9a8d4', c2: '#06b6d4', delay: '0.8s' },
    ];
    return (
      <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
        {partyGlobes.map((g, i) => (
          <div
            key={i}
            style={{
              left: g.left,
              right: g.right,
              top: 0,
              transformOrigin: 'top center',
              animation: `ornamentSway ${4.2 + i * 0.3}s ease-in-out ${g.delay} infinite alternate`,
            }}
            className={`absolute ${scaleClass} origin-top ${i === 1 || i === 2 ? 'hidden sm:block' : 'block'}`}
          >
            <svg width="60" height={g.h + 56} viewBox={`0 0 60 ${g.h + 56}`} className="drop-shadow-xl">
              <defs>
                <linearGradient id={`carn-${i}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={g.c1} />
                  <stop offset="100%" stopColor={g.c2} />
                </linearGradient>
              </defs>
              <line x1="30" y1="0" x2="30" y2={g.h} stroke="#fde047" strokeWidth="1.6" />
              <circle cx="30" cy={g.h + 22} r="20" fill={`url(#carn-${i})`} />
              <ellipse cx="23" cy={g.h + 15} rx="6" ry="3.5" transform={`rotate(-30 23 ${g.h + 15})`} fill="rgba(255,255,255,0.6)" />
            </svg>
          </div>
        ))}
      </div>
    );
  }

  if (season === 'summer') {
    return (
      <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
        {/* Tropical palm silhouette accents */}
        <svg className="absolute -top-2 -left-2 w-36 h-28 sm:w-48 sm:h-36 opacity-70" viewBox="0 0 180 140">
          <path d="M0,0 Q70,12 140,35 Q85,35 20,25 Z" fill="#0d9488" />
          <path d="M0,0 Q50,48 110,95 Q60,72 8,32 Z" fill="#0f766e" />
          <path d="M0,0 Q20,65 55,125 Q22,82 0,40 Z" fill="#115e59" />
        </svg>
        <svg className="absolute -top-2 -right-2 w-36 h-28 sm:w-48 sm:h-36 opacity-70 scale-x-[-1]" viewBox="0 0 180 140">
          <path d="M0,0 Q70,12 140,35 Q85,35 20,25 Z" fill="#0d9488" />
          <path d="M0,0 Q50,48 110,95 Q60,72 8,32 Z" fill="#0f766e" />
        </svg>
        {/* Radiant golden sun & coral starfish charm */}
        <div
          style={{ left: '5%', top: 0, transformOrigin: 'top center', animation: 'ornamentSway 5s ease-in-out infinite alternate' }}
          className={`absolute ${scaleClass} origin-top`}
        >
          <svg width="64" height="128" viewBox="0 0 64 128" className="drop-shadow-[0_0_16px_rgba(250,204,21,0.5)]">
            <line x1="32" y1="0" x2="32" y2="70" stroke="#fde047" strokeWidth="1.5" />
            <circle cx="32" cy="92" r="16" fill="#facc15" />
            <circle cx="32" cy="92" r="22" fill="none" stroke="#fde047" strokeWidth="2.5" strokeDasharray="4 5" />
          </svg>
        </div>
      </div>
    );
  }

  // Autumn hanging warm lanterns
  return (
    <div className={`${posClass} pointer-events-none z-[44] overflow-hidden`} aria-hidden="true">
      {[
        { left: '5%', h: 74, delay: '0s' },
        { right: '5%', h: 80, delay: '0.6s' },
      ].map((l, idx) => (
        <div
          key={idx}
          style={{
            left: l.left,
            right: l.right,
            top: 0,
            transformOrigin: 'top center',
            animation: `ornamentSway ${4.6 + idx * 0.4}s ease-in-out ${l.delay} infinite alternate`,
          }}
          className={`absolute ${scaleClass} origin-top`}
        >
          <svg width="60" height={l.h + 58} viewBox={`0 0 60 ${l.h + 58}`} className="drop-shadow-[0_0_16px_rgba(245,158,11,0.5)]">
            <line x1="30" y1="0" x2="30" y2={l.h} stroke="#f59e0b" strokeWidth="1.5" />
            <rect x="20" y={l.h} width="20" height="5" rx="2" fill="#92400e" />
            <ellipse cx="30" cy={l.h + 22} rx="17" ry="19" fill="#d97706" />
            <ellipse cx="30" cy={l.h + 22} rx="10" ry="17" fill="#fbbf24" opacity="0.85" />
            <rect x="20" y={l.h + 40} width="20" height="5" rx="2" fill="#92400e" />
          </svg>
        </div>
      ))}
    </div>
  );
};

export const BackgroundEffects: React.FC<BackgroundEffectsProps> = ({ config, previewMode = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isEnabled = !!config?.enabled;
  const effects = isEnabled && Array.isArray(config?.effects) ? config.effects : [];
  const intensity = config?.effectIntensity || 'medium';
  const multiplier = intensity === 'low' ? 0.55 : intensity === 'high' ? 1.65 : 1;

  const hasCanvasEffects = effects.some(
    (e) => e !== 'christmas_lights' && e !== 'aurora' && e !== 'ornaments'
  );
  const hasChristmasLights = isEnabled && effects.includes('christmas_lights');
  const hasOrnaments = isEnabled && effects.includes('ornaments');
  const hasAurora = isEnabled && effects.includes('aurora');

  useEffect(() => {
    if (!isEnabled || !hasCanvasEffects) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = previewMode ? canvas.parentElement?.clientWidth || window.innerWidth : window.innerWidth;
    let height = previewMode ? canvas.parentElement?.clientHeight || window.innerHeight : window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!canvas) return;
      width = previewMode ? canvas.parentElement?.clientWidth || 600 : window.innerWidth;
      height = previewMode ? canvas.parentElement?.clientHeight || 300 : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const areaFactor = Math.max(0.45, Math.min(1.6, (width * height) / (1440 * 900)));
    const particles: Particle[] = [];
    const rockets: FireworkRocket[] = [];

    const createParticle = (effect: VisualEffectId, randomY = false): Particle => {
      const yStart = randomY ? Math.random() * height : effect === 'hearts' || effect === 'bubbles' ? height + 20 : -20;

      switch (effect) {
        case 'snow':
          return {
            effect,
            x: Math.random() * width,
            y: yStart,
            vx: (Math.random() - 0.5) * 0.55,
            vy: 0.8 + Math.random() * 1.5,
            size: 2.2 + Math.random() * 5.2,
            alpha: 0.5 + Math.random() * 0.45,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.025,
            color: '#ffffff',
            phase: Math.random() * Math.PI * 2,
            variant: Math.random(),
          };
        case 'confetti':
          return {
            effect,
            x: Math.random() * width,
            y: yStart,
            vx: (Math.random() - 0.5) * 1.5,
            vy: 1.5 + Math.random() * 2.2,
            size: 5 + Math.random() * 6,
            alpha: 0.8 + Math.random() * 0.2,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.14,
            color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
            phase: Math.random() * Math.PI * 2,
          };
        case 'sparkles':
          return {
            effect,
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.22,
            vy: (Math.random() - 0.5) * 0.22,
            size: 2.4 + Math.random() * 4.2,
            alpha: Math.random(),
            rotation: Math.random() * Math.PI,
            vRot: 0.015,
            color: Math.random() > 0.35 ? '#fde047' : '#ffffff',
            phase: Math.random() * Math.PI * 2,
          };
        case 'hearts':
          return {
            effect,
            x: Math.random() * width,
            y: yStart,
            vx: (Math.random() - 0.5) * 0.8,
            vy: -(0.9 + Math.random() * 1.5),
            size: 9 + Math.random() * 11,
            alpha: 0.6 + Math.random() * 0.38,
            rotation: (Math.random() - 0.5) * 0.35,
            vRot: (Math.random() - 0.5) * 0.015,
            color: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)],
            phase: Math.random() * Math.PI * 2,
          };
        case 'leaves':
          return {
            effect,
            x: Math.random() * width,
            y: yStart,
            vx: (Math.random() - 0.3) * 1.1,
            vy: 1.0 + Math.random() * 1.5,
            size: 9 + Math.random() * 9,
            alpha: 0.75 + Math.random() * 0.25,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.045,
            color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
            phase: Math.random() * Math.PI * 2,
          };
        case 'bubbles':
          return {
            effect,
            x: Math.random() * width,
            y: yStart,
            vx: (Math.random() - 0.5) * 0.5,
            vy: -(0.8 + Math.random() * 1.4),
            size: 6 + Math.random() * 14,
            alpha: 0.25 + Math.random() * 0.4,
            rotation: 0,
            vRot: 0,
            color: '#67e8f9',
            phase: Math.random() * Math.PI * 2,
          };
        case 'bats':
          return {
            effect,
            x: Math.random() * width,
            y: Math.random() * (height * 0.75),
            vx: (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.8),
            vy: (Math.random() - 0.5) * 0.6,
            size: 13 + Math.random() * 11,
            alpha: 0.7 + Math.random() * 0.28,
            rotation: 0,
            vRot: 0,
            color: Math.random() > 0.25 ? '#1f122b' : '#f97316',
            phase: Math.random() * Math.PI * 2,
          };
        default:
          return {
            effect,
            x: Math.random() * width,
            y: yStart,
            vx: 0,
            vy: 1,
            size: 3,
            alpha: 0.7,
            rotation: 0,
            vRot: 0,
            color: '#ffffff',
            phase: 0,
          };
      }
    };

    const countByEffect: Record<VisualEffectId, number> = {
      snow: Math.round(58 * areaFactor * multiplier),
      confetti: Math.round(48 * areaFactor * multiplier),
      sparkles: Math.round(42 * areaFactor * multiplier),
      hearts: Math.round(26 * areaFactor * multiplier),
      leaves: Math.round(28 * areaFactor * multiplier),
      bubbles: Math.round(28 * areaFactor * multiplier),
      bats: Math.round(14 * areaFactor * multiplier),
      fireworks: 0,
      christmas_lights: 0,
      ornaments: 0,
      aurora: 0,
    };

    effects.forEach((ef) => {
      const targetCount = countByEffect[ef] || 0;
      for (let i = 0; i < targetCount; i++) {
        particles.push(createParticle(ef, true));
      }
    });

    const spawnFireworkExplosion = (x: number, y: number, color: string) => {
      const sparkCount = Math.round(28 * multiplier);
      for (let i = 0; i < sparkCount; i++) {
        const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.18;
        const speed = 1.6 + Math.random() * 4.0;
        particles.push({
          effect: 'fireworks',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.2 + Math.random() * 2.4,
          alpha: 1,
          rotation: 0,
          vRot: 0,
          color,
          phase: 0,
          life: 0,
          maxLife: 48 + Math.random() * 25,
        });
      }
    };

    let tick = 0;
    const render = () => {
      animationFrameId = requestAnimationFrame(render);
      tick++;
      ctx.clearRect(0, 0, width, height);

      // Firework spawner
      if (effects.includes('fireworks')) {
        const spawnInterval = intensity === 'high' ? 34 : intensity === 'low' ? 92 : 56;
        if (tick % spawnInterval === 10 && rockets.length < 5) {
          rockets.push({
            x: width * (0.15 + Math.random() * 0.7),
            y: height,
            targetY: height * (0.12 + Math.random() * 0.36),
            vy: -(6 + Math.random() * 3.5),
            color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
          });
        }

        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.y += r.vy;
          r.vy *= 0.985;

          ctx.save();
          ctx.beginPath();
          ctx.arc(r.x, r.y, 2.8, 0, Math.PI * 2);
          ctx.fillStyle = r.color;
          ctx.shadowBlur = 12;
          ctx.shadowColor = r.color;
          ctx.fill();
          ctx.restore();

          if (r.y <= r.targetY || r.vy > -1.5) {
            spawnFireworkExplosion(r.x, r.y, r.color);
            rockets.splice(i, 1);
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        if (p.effect === 'fireworks') {
          p.life = (p.life || 0) + 1;
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.045;
          p.vx *= 0.97;
          const progress = p.life / (p.maxLife || 60);
          if (progress >= 1) {
            particles.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - progress);
          ctx.fillStyle = p.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - progress * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        p.phase += 0.03;
        p.rotation += p.vRot;

        if (p.effect === 'snow' || p.effect === 'leaves' || p.effect === 'confetti') {
          p.x += p.vx + Math.sin(p.phase) * 0.55;
          p.y += p.vy;
          if (p.y > height + 25) {
            Object.assign(p, createParticle(p.effect, false));
          }
          if (p.x > width + 25) p.x = -20;
          if (p.x < -25) p.x = width + 20;
        } else if (p.effect === 'hearts' || p.effect === 'bubbles') {
          p.x += p.vx + Math.sin(p.phase) * 0.45;
          p.y += p.vy;
          if (p.y < -30) {
            Object.assign(p, createParticle(p.effect, false));
          }
        } else if (p.effect === 'sparkles') {
          p.x += p.vx;
          p.y += p.vy;
          p.alpha = 0.25 + Math.abs(Math.sin(p.phase * 1.4)) * 0.75;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;
        } else if (p.effect === 'bats') {
          p.x += p.vx;
          p.y += Math.sin(p.phase * 2) * 0.9 + p.vy;
          if (p.x > width + 40) p.x = -35;
          if (p.x < -40) p.x = width + 35;
          if (p.y < 20) p.y = 20;
          if (p.y > height * 0.85) p.y = height * 0.85;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.alpha;

        if (p.effect === 'snow') {
          if (p.size > 4.2 && (p.variant || 0) > 0.35) {
            ctx.shadowBlur = 6;
            ctx.shadowColor = 'rgba(255,255,255,0.7)';
            drawSnowflake(ctx, p.size * 1.35);
          } else {
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size);
            grad.addColorStop(0, 'rgba(255,255,255,1)');
            grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (p.effect === 'confetti') {
          ctx.fillStyle = p.color;
          ctx.scale(1, Math.cos(p.phase * 2));
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else if (p.effect === 'sparkles') {
          ctx.fillStyle = p.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          const s = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.9);
          ctx.lineTo(s * 0.42, -s * 0.42);
          ctx.lineTo(s * 1.9, 0);
          ctx.lineTo(s * 0.42, s * 0.42);
          ctx.lineTo(0, s * 1.9);
          ctx.lineTo(-s * 0.42, s * 0.42);
          ctx.lineTo(-s * 1.9, 0);
          ctx.lineTo(-s * 0.42, -s * 0.42);
          ctx.closePath();
          ctx.fill();
        } else if (p.effect === 'hearts') {
          const s = p.size * 0.58;
          const grad = ctx.createRadialGradient(-s * 0.3, -s * 0.2, s * 0.1, 0, s * 0.4, s * 1.6);
          grad.addColorStop(0, '#ffe4e6');
          grad.addColorStop(0.35, p.color);
          grad.addColorStop(1, '#881337');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.35);
          ctx.bezierCurveTo(-s, -s * 0.6, -s * 1.6, s * 0.4, 0, s * 1.5);
          ctx.bezierCurveTo(s * 1.6, s * 0.4, s, -s * 0.6, 0, s * 0.35);
          ctx.fill();
        } else if (p.effect === 'leaves') {
          drawDetailedLeaf(ctx, p.size * 0.8, p.color);
        } else if (p.effect === 'bubbles') {
          ctx.strokeStyle = 'rgba(165, 243, 252, 0.8)';
          ctx.lineWidth = 1.5;
          ctx.fillStyle = 'rgba(103, 232, 249, 0.14)';
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-p.size * 0.3, -p.size * 0.3, p.size * 0.24, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.72)';
          ctx.fill();
        } else if (p.effect === 'bats') {
          const wing = Math.sin(p.phase * 5) * (p.size * 0.38);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-p.size * 0.6, -p.size * 0.7 + wing, -p.size, 0);
          ctx.quadraticCurveTo(-p.size * 0.5, p.size * 0.25, 0, p.size * 0.32);
          ctx.quadraticCurveTo(p.size * 0.5, p.size * 0.25, p.size, 0);
          ctx.quadraticCurveTo(p.size * 0.6, -p.size * 0.7 + wing, 0, 0);
          ctx.fill();
        }

        ctx.restore();
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
    };
  }, [isEnabled, hasCanvasEffects, JSON.stringify(effects), intensity, previewMode]);

  if (!isEnabled) return null;

  const bgType = config?.backgroundType || 'theme';
  const resolvedBgImg = config?.backgroundImageUrl ? resolveDirectImageUrl(config.backgroundImageUrl) : '';
  const overlayOpacity = config?.overlayOpacity !== undefined ? config.overlayOpacity : 0.4;
  const overlayColor = config?.overlayColor || '#000000';

  const getAuroraColors = () => {
    switch (config?.season) {
      case 'christmas':
        return ['rgba(220, 38, 38, 0.24)', 'rgba(22, 163, 74, 0.24)', 'rgba(250, 204, 21, 0.16)'];
      case 'halloween':
        return ['rgba(249, 115, 22, 0.24)', 'rgba(147, 51, 234, 0.26)', 'rgba(234, 179, 8, 0.14)'];
      case 'valentine':
        return ['rgba(236, 72, 153, 0.25)', 'rgba(244, 63, 94, 0.22)', 'rgba(168, 85, 247, 0.16)'];
      case 'summer':
        return ['rgba(6, 182, 212, 0.26)', 'rgba(16, 185, 129, 0.22)', 'rgba(250, 204, 21, 0.18)'];
      default:
        return ['rgba(56, 189, 248, 0.22)', 'rgba(168, 85, 247, 0.22)', 'rgba(251, 191, 36, 0.16)'];
    }
  };

  const auroraPalette = getAuroraColors();
  const posClass = previewMode ? 'absolute inset-0' : 'fixed inset-0';

  return (
    <>
      <style>{`
        @keyframes ornamentSway {
          0% { transform: rotate(-3.5deg); }
          100% { transform: rotate(3.5deg); }
        }
        @keyframes bulbTwinkle {
          0% { opacity: 0.62; filter: brightness(0.85); }
          100% { opacity: 1; filter: brightness(1.25); }
        }
      `}</style>

      {/* 1. Page Background Layer */}
      {bgType !== 'theme' && (
        <div
          className={`${posClass} pointer-events-none z-0 overflow-hidden transition-all duration-700`}
          style={{
            backgroundColor: bgType === 'solid' ? config?.backgroundColor || '#030712' : undefined,
            backgroundImage:
              bgType === 'gradient'
                ? `linear-gradient(${config?.gradientDirection || '135deg'}, ${config?.gradientStart || '#071b1e'}, ${config?.gradientEnd || '#1a0b1c'})`
                : bgType === 'image' && resolvedBgImg
                  ? `url("${resolvedBgImg}")`
                  : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundAttachment: bgType === 'image' && config?.backgroundFixed !== false && !previewMode ? 'fixed' : 'scroll',
          }}
        >
          {/* Optional Contrast Overlay for Readability */}
          <div
            className="absolute inset-0 transition-opacity duration-500"
            style={{
              backgroundColor: overlayColor,
              opacity: overlayOpacity,
            }}
          />
        </div>
      )}

      {/* 2. Aurora Glow Effect */}
      {hasAurora && (
        <div className={`${posClass} pointer-events-none z-[1] overflow-hidden`}>
          <div
            className="absolute -top-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-3xl animate-pulse"
            style={{ background: auroraPalette[0], animationDuration: '6s' }}
          />
          <div
            className="absolute top-1/3 -right-32 w-[36rem] h-[36rem] rounded-full blur-3xl animate-pulse"
            style={{ background: auroraPalette[1], animationDuration: '8s' }}
          />
          <div
            className="absolute -bottom-32 left-1/3 w-[32rem] h-[32rem] rounded-full blur-3xl animate-pulse"
            style={{ background: auroraPalette[2], animationDuration: '7s' }}
          />
        </div>
      )}

      {/* 3. High-Quality Christmas Lights Garland */}
      {hasChristmasLights && <ChristmasLightsGarland previewMode={previewMode} />}

      {/* 4. 3D Seasonal Ornaments & Christmas Bambalinas */}
      {hasOrnaments && (
        <SeasonalOrnamentsOverlay season={config?.season} previewMode={previewMode} />
      )}

      {/* 5. HiDPI Multi-Effect Particle Canvas */}
      {hasCanvasEffects && (
        <canvas
          ref={canvasRef}
          className={`${posClass} pointer-events-none z-[35]`}
          aria-hidden="true"
        />
      )}
    </>
  );
};

export default BackgroundEffects;
