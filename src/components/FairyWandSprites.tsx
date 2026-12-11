import React from 'react';

interface FairySpriteProps {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  tiltDeg: number;
  wingFlap: number;
  wandSwingDeg: number;
}

/**
 * Luminous golden storybook fairy holding a glowing star-tipped magic wand,
 * with translucent iridescent fluttering wings.
 */
export const FairySprite: React.FC<FairySpriteProps> = ({
  x,
  y,
  scale,
  opacity,
  tiltDeg,
  wingFlap,
  wandSwingDeg,
}) => {
  if (opacity <= 0.01 || scale <= 0.01) return null;

  const upperWingScaleX = 0.42 + 0.58 * wingFlap;
  const lowerWingScaleX = 0.5 + 0.5 * (1 - wingFlap * 0.65);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-30"
      style={{
        transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale}) rotate(${tiltDeg}deg)`,
        opacity,
        willChange: 'transform, opacity',
        filter:
          'drop-shadow(0 0 16px rgba(253, 224, 71, 0.72)) drop-shadow(0 0 34px rgba(251, 191, 36, 0.35))',
      }}
    >
      <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
        <defs>
          <radialGradient id="fairyAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#fde047" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="fairyWingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.92" />
            <stop offset="45%" stopColor="#bae6fd" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="fairyDressGrad" x1="25%" y1="0%" x2="75%" y2="100%">
            <stop offset="0%" stopColor="#fffef5" />
            <stop offset="45%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id="wandShaftGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="50%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
        </defs>

        {/* Soft ambient fairy glow aura */}
        <circle cx="74" cy="76" r="56" fill="url(#fairyAura)" />

        {/* Upper translucent iridescent fairy wing */}
        <g transform={`translate(66 64) scale(${upperWingScaleX} 1) translate(-66 -64)`}>
          <path
            d="M66 64 C44 30, 14 22, 16 44 C18 60, 42 68, 64 70 Z"
            fill="url(#fairyWingGrad)"
            stroke="#fef9c3"
            strokeWidth="1.2"
          />
          <path
            d="M62 63 C46 42, 26 36, 28 46"
            stroke="#ffffff"
            strokeOpacity="0.55"
            strokeWidth="0.9"
            strokeLinecap="round"
          />
        </g>

        {/* Lower delicate fairy wing */}
        <g transform={`translate(64 72) scale(${lowerWingScaleX} 1) translate(-64 -72)`}>
          <path
            d="M64 72 C42 74, 22 92, 32 104 C42 114, 58 96, 66 80 Z"
            fill="url(#fairyWingGrad)"
            stroke="#fde68a"
            strokeOpacity="0.85"
            strokeWidth="1.1"
          />
        </g>

        {/* Flowing hair bun & ribbon strand */}
        <circle cx="67" cy="40" r="6.2" fill="#fde68a" />
        <path
          d="M63 40 C52 38, 48 48, 55 54"
          stroke="#fef08a"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Head */}
        <circle cx="74" cy="48" r="8.2" fill="url(#fairyDressGrad)" />

        {/* Graceful arched torso & petal starlight gown */}
        <path
          d="M72 56 C76 62, 79 70, 77 78 C88 86, 95 98, 92 109 C82 105, 76 111, 70 116 C64 109, 57 109, 50 105 C56 94, 62 82, 67 74 C66 66, 68 59, 72 56 Z"
          fill="url(#fairyDressGrad)"
          stroke="#fffbeb"
          strokeWidth="0.9"
        />

        {/* Delicate trailing feet in mid-flight pose */}
        <path
          d="M66 108 C61 120, 56 128, 52 136 M76 111 C75 123, 73 132, 75 140"
          stroke="#fde68a"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Back balancing arm */}
        <path
          d="M69 62 C60 66, 54 73, 49 78"
          stroke="#fef08a"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Outstretched arm & swinging golden star-tipped Magic Wand */}
        <g transform={`translate(76 62) rotate(${wandSwingDeg}) translate(-76 -62)`}>
          <path
            d="M75 62 C86 60, 95 58, 104 54"
            stroke="#fffbeb"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Slender magic wand */}
          <line
            x1="103"
            y1="55"
            x2="136"
            y2="34"
            stroke="url(#wandShaftGrad)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Radiant 4-point star wand tip */}
          <circle cx="137" cy="33" r="11" fill="#fde047" fillOpacity="0.32" />
          <path
            d="M137 21 L139.6 30.2 L149 33 L139.6 35.8 L137 45 L134.4 35.8 L125 33 L134.4 30.2 Z"
            fill="#ffffff"
            stroke="#fbbf24"
            strokeWidth="0.8"
          />
        </g>
      </svg>
    </div>
  );
};

interface GoldenKeySpriteProps {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  rotationDeg: number;
  isConjuring: boolean;
  keyInserted: boolean;
}

/**
 * Ornate royal golden skeleton key conjured from fairy stardust,
 * designed to glide into the archway keyhole and turn 90 degrees.
 */
export const GoldenKeySprite: React.FC<GoldenKeySpriteProps> = ({
  x,
  y,
  scale,
  opacity,
  rotationDeg,
  isConjuring,
  keyInserted,
}) => {
  if (opacity <= 0.01 || scale <= 0.01) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-30"
      style={{
        transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale}) rotate(${rotationDeg}deg)`,
        opacity,
        willChange: 'transform, opacity',
        filter:
          'drop-shadow(0 0 14px rgba(253, 224, 71, 0.9)) drop-shadow(0 0 28px rgba(245, 158, 11, 0.55))',
      }}
    >
      <svg width="96" height="56" viewBox="0 0 96 56" fill="none">
        <defs>
          <linearGradient id="royalKeyGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="32%" stopColor="#fde047" />
            <stop offset="72%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#fef08a" />
          </linearGradient>
        </defs>

        {/* Subtle conjuring or lock-turn aura ring */}
        {(isConjuring || keyInserted) && (
          <circle
            cx={keyInserted ? 70 : 46}
            cy="28"
            r={keyInserted ? 20 : 25}
            stroke="#fef08a"
            strokeOpacity={keyInserted ? 0.8 : 0.45}
            strokeWidth="1.4"
            strokeDasharray={isConjuring ? '4 4' : undefined}
          />
        )}

        {/* Ornate Royal Filigree Bow (Handle) */}
        <circle cx="22" cy="28" r="13.5" stroke="url(#royalKeyGold)" strokeWidth="3.6" />
        <circle cx="22" cy="14" r="4.2" stroke="url(#royalKeyGold)" strokeWidth="2.2" />
        <circle cx="22" cy="42" r="4.2" stroke="url(#royalKeyGold)" strokeWidth="2.2" />
        <circle cx="8.5" cy="28" r="4.2" stroke="url(#royalKeyGold)" strokeWidth="2.2" />
        {/* Tiny 4-point star emblem inside the key bow */}
        <path
          d="M22 20 L23.8 26.2 L30 28 L23.8 29.8 L22 36 L20.2 29.8 L14 28 L20.2 26.2 Z"
          fill="#fffbeb"
        />

        {/* Collar Rings & Sleek Shaft */}
        <rect x="36" y="23.5" width="3.5" height="9" rx="1.6" fill="#fef08a" />
        <rect x="41.5" y="25" width="3" height="6" rx="1.4" fill="#f59e0b" />
        <rect x="38" y="25.8" width="46" height="4.4" rx="2.2" fill="url(#royalKeyGold)" />

        {/* Ornate Skeleton Key Bit Teeth */}
        <path
          d="M68 30 L68 41 L73.5 41 L73.5 35.5 L77.5 35.5 L77.5 41 L83 41 L83 30 Z"
          fill="url(#royalKeyGold)"
          stroke="#fffbeb"
          strokeWidth="0.9"
        />
        {/* Gleaming tip */}
        <circle cx="84.5" cy="28" r="2.6" fill="#fffbeb" />
      </svg>
    </div>
  );
};
