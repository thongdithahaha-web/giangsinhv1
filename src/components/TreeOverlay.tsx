import React from 'react';
import {
  Gift,
  ImagePlus,
  MailOpen,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

interface TreeOverlayProps {
  isMusicPlaying: boolean;
  onToggleMusic: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  scattered: boolean;
  onToggleScatter: () => void;
  onResetCamera: () => void;
  onOpenLetter: () => void;
  openedGiftsCount: number;
  totalGifts: number;
  onResetOpenedGifts: () => void;
  onTriggerPhotoUpload: () => void;
  onOpenAdmin: () => void;
  dockOpen: boolean;
  giftToast: string | null;
}

export const TreeOverlay: React.FC<TreeOverlayProps> = ({
  isMusicPlaying,
  onToggleMusic,
  autoRotate,
  onToggleAutoRotate,
  scattered,
  onToggleScatter,
  onResetCamera,
  onOpenLetter,
  openedGiftsCount,
  totalGifts,
  onResetOpenedGifts,
  onTriggerPhotoUpload,
  onOpenAdmin,
  dockOpen,
  giftToast,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Row: Clean Music Control on right (no top-left toggle button; press L to open/hide controls) */}
      <div className="flex w-full items-start justify-end">
        <button
          type="button"
          onClick={onToggleMusic}
          aria-pressed={isMusicPlaying}
          aria-label={isMusicPlaying ? 'Tạm dừng nhạc Giáng Sinh' : 'Phát nhạc Giáng Sinh'}
          className="pointer-events-auto flex h-10 items-center gap-2 rounded-full border border-amber-400/55 bg-[#12151f]/90 px-4 text-sm font-medium text-amber-300 transition-colors hover:border-amber-300 hover:bg-[#1a1f2e] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {isMusicPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5 fill-amber-300" />
              <span>Pause Music</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-amber-300" />
              <span>Play Music</span>
            </>
          )}
        </button>
      </div>

      {/* Bottom Center: Gift Toast & Keyboard-Toggled Control Dock (L) */}
      <div className="flex w-full flex-col items-center gap-2.5">
        {giftToast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border border-amber-400/45 bg-[#0e1320]/95 px-4 py-2.5 text-center text-sm text-amber-100 shadow-lg"
          >
            <Gift className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{giftToast}</span>
          </div>
        )}

        {dockOpen && (
          <div className="pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#0b101d]/95 p-2 shadow-2xl">
            <button
              type="button"
              onClick={onOpenLetter}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-500/30 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <MailOpen className="h-3.5 w-3.5" />
              <span>Mở hộp quà kế tiếp</span>
              <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-rose-200/80">
                Q
              </kbd>
            </button>

            {openedGiftsCount > 0 && (
              <button
                type="button"
                onClick={onResetOpenedGifts}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 tabular-nums"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Đóng lại quà ({openedGiftsCount}/{totalGifts})</span>
                <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-amber-200/80">
                  D
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleAutoRotate}
              aria-pressed={autoRotate}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                autoRotate
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{autoRotate ? 'Đang xoay' : 'Tự động xoay'}</span>
              <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] opacity-80">
                X
              </kbd>
            </button>

            <button
              type="button"
              onClick={onToggleScatter}
              aria-pressed={scattered}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                scattered
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{scattered ? 'Thu lại cây thông' : 'Bung hạt sao'}</span>
              <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] opacity-80">
                B
              </kbd>
            </button>

            <button
              type="button"
              onClick={onTriggerPhotoUpload}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/40 hover:bg-white/10 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Treo ảnh của bạn</span>
              <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-slate-300/80">
                T
              </kbd>
            </button>

            <button
              type="button"
              onClick={onResetCamera}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Góc nhìn gốc</span>
              <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-slate-300/80">
                G
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Quản trị nhạc</span>
              <kbd className="ml-0.5 rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-sky-200/80">
                A
              </kbd>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
