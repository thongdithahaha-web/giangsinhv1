import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Gift, PenLine, Check, X } from 'lucide-react';
import type { GiftLetterContent } from '../tree/treeMath';
import { computeTypewriterState, getCharDelayMs } from '../utils/typewriter';

interface GiftLetterModalProps {
  letters: GiftLetterContent[];
  activeIndex: number | null;
  openedCount: number;
  totalGifts: number;
  onClose: () => void;
  onSaveCustomLetter: (index: number, lines: string[], signature: string) => void;
}

/**
 * Custom botanical winter sprig + crimson poinsettia + snowflake cover SVG
 * inspired by traditional embossed folded Christmas greeting cards.
 */
const CardCoverArtwork: React.FC = () => (
  <svg
    viewBox="0 0 320 440"
    className="pointer-events-none absolute inset-0 h-full w-full"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="poinsettiaGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="100%" stopColor="#991b1b" />
      </radialGradient>
      <linearGradient id="goldFoil" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#d97706" />
        <stop offset="100%" stopColor="#fde047" />
      </linearGradient>
    </defs>

    {/* Delicate inner hairline border */}
    <rect
      x="14"
      y="14"
      width="292"
      height="412"
      rx="6"
      fill="none"
      stroke="rgba(180, 138, 92, 0.35)"
      strokeWidth="1.2"
    />

    {/* Top frosted pine sprigs */}
    <g stroke="#8ba6a9" strokeWidth="2.4" strokeLinecap="round" opacity="0.88">
      <path d="M 10 0 L 42 54 M 24 18 L 12 42 M 30 30 L 58 26 M 36 42 L 24 62" />
      <path d="M 92 0 L 116 48 M 102 18 L 82 32 M 106 28 L 134 22 M 112 38 L 96 54" />
      <path d="M 176 0 L 164 56 M 170 20 L 146 30 M 168 32 L 194 40 M 165 44 L 148 56" />
      <path d="M 248 0 L 222 52 M 238 18 L 214 18 M 232 30 L 254 42" />
    </g>

    {/* Top-left pearl bauble & holly berries */}
    <circle cx="66" cy="24" r="15" fill="#e5dfd6" stroke="#c8bfb2" strokeWidth="1.5" />
    <circle cx="61" cy="19" r="4" fill="#ffffff" opacity="0.7" />
    <circle cx="118" cy="40" r="4.5" fill="#991b1b" />
    <circle cx="127" cy="46" r="3.5" fill="#b91c1c" />

    {/* Top-right crimson poinsettia blossom */}
    <g transform="translate(274, 42)">
      <ellipse cx="-24" cy="6" rx="18" ry="8" fill="#1e3a34" transform="rotate(-18)" />
      <ellipse cx="6" cy="24" rx="16" ry="7" fill="#1e3a34" transform="rotate(64)" />
      <ellipse cx="-22" cy="-8" rx="22" ry="9" fill="url(#poinsettiaGlow)" transform="rotate(16)" />
      <ellipse cx="22" cy="-6" rx="22" ry="9" fill="url(#poinsettiaGlow)" transform="rotate(-20)" />
      <ellipse cx="-14" cy="16" rx="22" ry="9" fill="url(#poinsettiaGlow)" transform="rotate(-48)" />
      <ellipse cx="14" cy="16" rx="22" ry="9" fill="url(#poinsettiaGlow)" transform="rotate(48)" />
      <ellipse cx="0" cy="-20" rx="9" ry="20" fill="url(#poinsettiaGlow)" />
      <circle cx="0" cy="0" r="6" fill="#facc15" />
      <circle cx="-3" cy="-2" r="2" fill="#fef08a" />
      <circle cx="3" cy="2" r="1.8" fill="#fef08a" />
    </g>

    {/* Crisp snowflakes */}
    <g stroke="#5b6670" strokeWidth="1.4" strokeLinecap="round" opacity="0.75">
      <g transform="translate(64, 128)">
        <path d="M 0 -18 L 0 18 M -15.6 -9 L 15.6 9 M -15.6 9 L 15.6 -9" />
        <path d="M -4 -12 L 0 -8 L 4 -12 M -4 12 L 0 8 L 4 12" fill="none" />
      </g>
      <g transform="translate(256, 294) scale(0.9)">
        <path d="M 0 -18 L 0 18 M -15.6 -9 L 15.6 9 M -15.6 9 L 15.6 -9" />
        <path d="M -4 -12 L 0 -8 L 4 -12 M -4 12 L 0 8 L 4 12" fill="none" />
      </g>
    </g>
    <g stroke="#be123c" strokeWidth="1.3" strokeLinecap="round" opacity="0.72">
      <g transform="translate(248, 152) scale(0.55)">
        <path d="M 0 -16 L 0 16 M -14 -8 L 14 8 M -14 8 L 14 -8" />
      </g>
      <g transform="translate(66, 282) scale(0.55)">
        <path d="M 0 -16 L 0 16 M -14 -8 L 14 8 M -14 8 L 14 -8" />
      </g>
    </g>

    {/* Bottom frosted pine sprigs + golden star + crimson berries */}
    <g stroke="#8ba6a9" strokeWidth="2.4" strokeLinecap="round" opacity="0.9">
      <path d="M 28 440 L 64 380 M 44 414 L 22 406 M 52 402 L 78 410" />
      <path d="M 140 440 L 118 386 M 130 416 L 106 418 M 125 402 L 148 394" />
      <path d="M 218 440 L 246 382 M 232 412 L 208 408 M 238 400 L 266 408" />
      <path d="M 284 440 L 298 388 M 290 416 L 270 404" />
    </g>
    <polygon
      points="116,386 121,398 134,398 124,406 128,418 116,410 104,418 108,406 98,398 111,398"
      fill="url(#goldFoil)"
    />
    <circle cx="196" cy="404" r="5" fill="#b91c1c" />
    <circle cx="48" cy="420" r="4.5" fill="#991b1b" />
    <circle cx="242" cy="424" r="4" fill="#b91c1c" />
  </svg>
);

/**
 * Cute pixel-inspired winter bunny sending a floating pink heart (playful nod to the reference page).
 */
const CuteBunnyArtwork: React.FC = () => (
  <div className="flex flex-col items-center">
    <svg viewBox="0 0 64 48" className="animate-float-heart mb-1 h-8 w-10" aria-hidden="true">
      <path
        d="M32 40 C32 40 12 27 12 16 C12 10 17 6 22 6 C26 6 30 9 32 12 C34 9 38 6 42 6 C47 6 52 10 52 16 C52 27 32 40 32 40 Z"
        fill="#f9a8d4"
        stroke="#ec4899"
        strokeWidth="2"
      />
    </svg>
    <svg viewBox="0 0 120 100" className="h-24 w-28" aria-hidden="true">
      {/* Cozy shadow */}
      <ellipse cx="62" cy="88" rx="34" ry="7" fill="rgba(180, 142, 110, 0.22)" />
      {/* Ears */}
      <ellipse cx="47" cy="24" rx="7" ry="18" fill="#ffffff" stroke="#1e293b" strokeWidth="3" transform="rotate(-14 47 24)" />
      <ellipse cx="59" cy="22" rx="7" ry="18" fill="#ffffff" stroke="#1e293b" strokeWidth="3" transform="rotate(-4 59 22)" />
      <ellipse cx="59" cy="24" rx="3" ry="11" fill="#fbcfe8" transform="rotate(-4 59 24)" />
      {/* Fluffy body & head */}
      <path
        d="M 32 76 C 24 62 30 42 46 38 C 56 30 78 30 86 44 C 94 56 88 76 74 82 C 62 86 40 86 32 76 Z"
        fill="#ffffff"
        stroke="#1e293b"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Tail */}
      <circle cx="28" cy="68" r="8" fill="#ffffff" stroke="#1e293b" strokeWidth="3" />
      {/* Happy closed eye, blush & nose */}
      <path d="M 69 47 Q 74 43 79 47" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="70" cy="54" rx="6" ry="3.5" fill="#fbcfe8" />
      <circle cx="85" cy="50" r="2.6" fill="#f472b6" />
      {/* Little festive scarf */}
      <path d="M 48 64 Q 65 72 82 64" fill="none" stroke="#dc2626" strokeWidth="6" strokeLinecap="round" />
      <path d="M 55 68 L 51 82" stroke="#dc2626" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  </div>
);

const TypingCaret: React.FC = () => (
  <span
    aria-hidden="true"
    className="animate-caret-blink ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-[#be123c]"
  />
);

export const GiftLetterModal: React.FC<GiftLetterModalProps> = ({
  letters,
  activeIndex,
  openedCount,
  totalGifts,
  onClose,
  onSaveCustomLetter,
}) => {
  const [isCardOpen, setIsCardOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftBody, setDraftBody] = useState('');
  const [draftSignature, setDraftSignature] = useState('');
  const [visibleChars, setVisibleChars] = useState(0);

  const active = activeIndex !== null ? letters[activeIndex] ?? null : null;

  // Flatten active letter characters once so timer cadence knows exact next character
  const flatChars = useMemo(() => {
    if (!active) return [];
    return [...active.lines.flatMap((l) => Array.from(l)), ...Array.from(active.signature)];
  }, [active]);

  // Auto-open the 3D cover smoothly shortly after opening a gift box
  useEffect(() => {
    if (activeIndex === null) {
      setIsCardOpen(false);
      setIsEditing(false);
      setVisibleChars(0);
      return;
    }
    setIsEditing(false);
    setIsCardOpen(false);
    setVisibleChars(0);
    const openTimer = window.setTimeout(() => {
      setIsCardOpen(true);
    }, 320);
    return () => window.clearTimeout(openTimer);
  }, [activeIndex]);

  // Reset typewriter when cover folds closed, or replay when opened / text saved
  useEffect(() => {
    if (!active || !isCardOpen || isEditing) {
      if (!isCardOpen) setVisibleChars(0);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setVisibleChars(flatChars.length);
      return;
    }

    setVisibleChars(0);
    let current = 0;
    let timerId = 0;

    const step = () => {
      current += 1;
      setVisibleChars(current);
      if (current < flatChars.length) {
        const delay = getCharDelayMs(flatChars[current - 1] ?? 'a');
        timerId = window.setTimeout(step, delay);
      }
    };

    // Wait briefly for the 3D cover hinge to swing past halfway before ink begins writing
    timerId = window.setTimeout(step, 340);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [active, isCardOpen, isEditing, flatChars]);

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditing) setIsEditing(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, isEditing, onClose]);

  if (activeIndex === null || !active) return null;

  const typed = computeTypewriterState(active.lines, active.signature, visibleChars);

  const handleStartEdit = () => {
    setDraftBody(active.lines.join('\n'));
    setDraftSignature(active.signature);
    setIsCardOpen(true);
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    const cleaned = draftBody
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (cleaned.length > 0) {
      onSaveCustomLetter(
        activeIndex,
        cleaned,
        draftSignature.trim() || '♥ Your friend ♥',
      );
    }
    setIsEditing(false);
  };

  const handleRevealAll = () => {
    if (!typed.isComplete && !isEditing) {
      setVisibleChars(typed.totalChars);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gift-letter-heading"
      data-typing={typed.isComplete ? 'done' : 'typing'}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#03060f]/86 p-4 sm:p-6"
      onClick={onClose}
    >
      {/* Top bar inside modal: Opened progress & Close button */}
      <div
        className="mb-3 flex w-full max-w-[680px] items-center justify-between text-xs text-amber-200/90"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <span className="tabular-nums">Đã mở {openedCount}/{totalGifts} hộp quà</span>
          <span aria-hidden="true">·</span>
          <span>{active.label}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thiệp Giáng Sinh"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0f1628] text-slate-200 transition-colors hover:border-amber-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 3D Folding Greeting Card Stage blooming out of fairy-tale golden light */}
      <div
        className="card-scene animate-fairy-letter-bloom relative flex w-full max-w-[680px] items-center justify-center py-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="animate-fairy-aura pointer-events-none absolute h-[420px] w-[420px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(254,240,138,0.68) 0%, rgba(245,158,11,0.28) 42%, rgba(245,158,11,0) 72%)',
          }}
        />
        <div
          className={`card-book relative h-[430px] w-[310px] sm:h-[455px] sm:w-[330px] ${
            isCardOpen ? 'md:translate-x-[155px]' : 'translate-x-0'
          }`}
        >
          {/* RIGHT PAGE (Stationery Letter Interior with Typewriter Effect) */}
          <div
            onClick={handleRevealAll}
            className="letter-ruled-bg absolute inset-0 flex flex-col justify-between overflow-hidden rounded-r-xl rounded-l-sm border border-[#d8c7b2] bg-[#faf6ef] p-6 text-[#2c2520] shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:p-7"
          >
            {/* Subtle page spine shadow */}
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-black/15 to-transparent"
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-col">
              <div className="mb-3 border-b border-rose-200/80 pb-2.5 text-center">
                <h2
                  id="gift-letter-heading"
                  className="font-display text-lg font-extrabold tracking-[0.14em] text-[#be123c] sm:text-xl"
                >
                  {active.heading}
                </h2>
              </div>

              {isEditing ? (
                <div className="flex flex-col gap-2.5" onClick={(e) => e.stopPropagation()}>
                  <label className="text-xs font-semibold text-stone-600" htmlFor="letter-body-input">
                    Lời chúc của bạn
                  </label>
                  <textarea
                    id="letter-body-input"
                    rows={6}
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    className="w-full resize-none rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm leading-relaxed text-stone-800 focus:border-rose-500 focus:outline-none"
                  />
                  <label className="text-xs font-semibold text-stone-600" htmlFor="letter-sig-input">
                    Ký tên
                  </label>
                  <input
                    id="letter-sig-input"
                    type="text"
                    value={draftSignature}
                    onChange={(e) => setDraftSignature(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-800 focus:border-rose-500 focus:outline-none"
                  />
                  <div className="mt-1 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="flex items-center gap-1 rounded-lg bg-[#be123c] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9f1239]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Lưu thư</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  aria-live="polite"
                  className="space-y-2.5 pt-1 text-center text-[14px] leading-[1.68] text-[#3a2f2a] sm:text-[15px]"
                >
                  {typed.visibleLines.map((lineText, i) => {
                    const isActiveLine = !typed.isComplete && typed.activeLineIndex === i;
                    if (!lineText && !isActiveLine) return null;
                    return (
                      <p key={i} className="min-h-[1.68em] font-medium">
                        {lineText}
                        {isActiveLine && <TypingCaret />}
                      </p>
                    );
                  })}
                </div>
              )}
            </div>

            {!isEditing && (
              <div className="relative z-10 mt-4 border-t border-rose-200/70 pt-3 text-right">
                <p
                  className="min-h-[1.5em] text-sm font-semibold italic text-[#be123c] sm:text-base"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  {typed.visibleSignature}
                  {!typed.isComplete && typed.typingSignature && <TypingCaret />}
                </p>
              </div>
            )}
          </div>

          {/* FOLDING FRONT COVER (Swings open in 3D on the left hinge) */}
          <div
            onClick={() => setIsCardOpen((prev) => !prev)}
            role="button"
            tabIndex={0}
            aria-label={isCardOpen ? 'Gấp bìa thiệp lại' : 'Mở bìa thiệp Giáng Sinh'}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsCardOpen((prev) => !prev);
              }
            }}
            className={`card-cover absolute inset-0 z-20 cursor-pointer ${
              isCardOpen ? 'card-cover-open' : ''
            }`}
          >
            {/* Front Face of Cover */}
            <div className="card-face absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-r-xl rounded-l-sm border border-[#d6c9bc] bg-[#ebe5de] px-6 text-center shadow-[10px_18px_40px_rgba(0,0,0,0.48)]">
              <CardCoverArtwork />
              <div className="relative z-10 flex flex-col items-center">
                <span className="font-display text-sm font-bold tracking-[0.32em] text-[#5c5752]">
                  MERRY
                </span>
                <span
                  className="mt-1 text-5xl font-bold italic text-[#be123c] drop-shadow-sm sm:text-[52px]"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  Christmas
                </span>
                <span className="mt-8 rounded-full border border-[#be123c]/25 bg-white/75 px-3.5 py-1 text-xs font-medium text-[#7f1d1d]">
                  Chạm để mở thiệp
                </span>
              </div>
            </div>

            {/* Inner Left Page (Visible when cover swings open) */}
            <div className="card-face card-face-back absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-l-xl rounded-r-sm border border-[#d8c7b2] bg-[#f5efe6] p-6 text-center shadow-[-8px_18px_36px_rgba(0,0,0,0.38)]">
              <div className="pointer-events-none absolute inset-3 rounded-lg border border-amber-700/20" />
              <CuteBunnyArtwork />
              <p
                className="mt-4 text-lg font-semibold italic text-[#be123c]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                Gửi đến cậu
              </p>
              <p className="mt-1.5 max-w-[200px] text-xs leading-relaxed text-[#6b5b4e]">
                Một lá thư nhỏ từ hộp quà dưới cây thông Noel 3D.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar (Single-letter rule: close to open another 3D gift box) */}
      <div
        className="mt-4 flex flex-wrap items-center justify-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setIsCardOpen((prev) => !prev)}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <BookOpen className="h-4 w-4" />
          <span>{isCardOpen ? 'Gấp bìa thiệp' : 'Mở thiệp'}</span>
        </button>

        <button
          type="button"
          onClick={handleStartEdit}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0f1628] px-3.5 text-xs font-medium text-slate-100 transition-colors hover:border-amber-400/40 hover:bg-white/15 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <PenLine className="h-3.5 w-3.5" />
          <span>Tự viết lời chúc</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3.5 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Gift className="h-3.5 w-3.5" />
          <span>Đóng để mở quà khác</span>
        </button>
      </div>
    </div>
  );
};
