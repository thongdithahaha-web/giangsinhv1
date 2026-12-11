import React, { useEffect, useMemo } from 'react';

export interface FairyLightRevealProps {
  originX: number;
  originY: number;
  onComplete: () => void;
}

interface SparklePoint {
  x: number;
  y: number;
  size: number;
  delayMs: number;
}

/**
 * Fairy-tale magical light beam that arcs upward from the opened 3D gift box
 * to screen center, bursts into a golden starburst halo, and unfurls the letter.
 */
export const FairyLightReveal: React.FC<FairyLightRevealProps> = ({
  originX,
  originY,
  onComplete,
}) => {
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReduced ? 40 : 760;
    const timer = window.setTimeout(onComplete, durationMs);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  const geometry = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const targetX = vw * 0.5;
    const targetY = vh * 0.47;

    // Graceful upward fairy-tale S-curve lifting smoothly from the opened gift box to screen center
    const dx = targetX - originX;
    const dy = originY - targetY;
    const ctrlX = originX + dx * 0.28 + (dx >= 0 ? -36 : 36);
    const ctrlY = targetY + dy * 0.34;

    const pathD = `M ${originX.toFixed(1)} ${originY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;

    // Deterministic shimmering stardust along the quadratic Bézier arc
    const sparkles: SparklePoint[] = [];
    for (let i = 0; i < 18; i++) {
      const t = (i + 0.4) / 18;
      const omt = 1 - t;
      const px = omt * omt * originX + 2 * omt * t * ctrlX + t * t * targetX;
      const py = omt * omt * originY + 2 * omt * t * ctrlY + t * t * targetY;
      const scatterAngle = i * 2.39996;
      const scatterR = 10 + (i % 4) * 11;
      sparkles.push({
        x: px + Math.cos(scatterAngle) * scatterR,
        y: py + Math.sin(scatterAngle) * scatterR,
        size: 3.2 + (i % 3) * 2.4,
        delayMs: Math.round(t * 420),
      });
    }

    return { vw, vh, targetX, targetY, pathD, sparkles };
  }, [originX, originY]);

  return (
    <div
      onClick={onComplete}
      aria-hidden="true"
      className="fixed inset-0 z-40 cursor-pointer overflow-hidden"
    >
      {/* Subtle golden theatrical dim around edges while light beam rises */}
      <div className="fairy-backdrop-fade pointer-events-none absolute inset-0 bg-[#03060f]/58" />

      <svg
        viewBox={`0 0 ${geometry.vw} ${geometry.vh}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="fairyBeamGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.18" />
            <stop offset="45%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
          </linearGradient>
          <radialGradient id="fairyOrbGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="28%" stopColor="#fef08a" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <filter id="fairySoftGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Source flash at the opened 3D gift box */}
        <g transform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)})`}>
          <circle r={56} fill="url(#fairyOrbGlow)" className="fairy-origin-flash" />
        </g>

        {/* Wide soft golden ribbon aura */}
        <path
          d={geometry.pathD}
          fill="none"
          stroke="url(#fairyBeamGrad)"
          strokeWidth="22"
          strokeLinecap="round"
          opacity="0.38"
          filter="url(#fairySoftGlow)"
          pathLength={100}
          className="fairy-beam-stroke"
        />

        {/* Crisp luminous inner core light ray */}
        <path
          d={geometry.pathD}
          fill="none"
          stroke="#fffbeb"
          strokeWidth="4.5"
          strokeLinecap="round"
          filter="url(#fairySoftGlow)"
          pathLength={100}
          className="fairy-beam-stroke"
        />

        {/* Trailing fairy stardust sparks along the rising light ray */}
        {geometry.sparkles.map((sp, idx) => (
          <g key={idx} transform={`translate(${sp.x.toFixed(1)}, ${sp.y.toFixed(1)})`}>
            <path
              d={`M 0 ${-sp.size * 1.6} L ${sp.size * 0.42} ${-sp.size * 0.42} L ${sp.size * 1.6} 0 L ${sp.size * 0.42} ${sp.size * 0.42} L 0 ${sp.size * 1.6} L ${-sp.size * 0.42} ${sp.size * 0.42} L ${-sp.size * 1.6} 0 L ${-sp.size * 0.42} ${-sp.size * 0.42} Z`}
              fill="#fef9c3"
              className="fairy-sparkle-pop"
              style={{ animationDelay: `${sp.delayMs}ms` }}
            />
          </g>
        ))}

        {/* Golden starburst bloom at screen center right as the letter unfurls */}
        <g transform={`translate(${geometry.targetX.toFixed(1)}, ${geometry.targetY.toFixed(1)})`}>
          <g className="fairy-center-burst">
            <circle r="145" fill="url(#fairyOrbGlow)" />
            <path
              d="M 0 -98 L 10 -14 L 98 0 L 10 14 L 0 98 L -10 14 L -98 0 L -10 -14 Z"
              fill="#fffbeb"
              opacity="0.92"
            />
            <path
              d="M -54 -54 L -6 -6 L 54 -54 L 6 6 L 54 54 L 0 9 L -54 54 L -6 -6 Z"
              fill="#fde047"
              opacity="0.72"
            />
          </g>
        </g>
      </svg>
    </div>
  );
};
