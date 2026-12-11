import React, { useRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Gift,
  ImagePlus,
  MailOpen,
  Music2,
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
  activeTrackTitle: string | null;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  scattered: boolean;
  onToggleScatter: () => void;
  onResetCamera: () => void;
  onOpenSurprise: () => void;
  onOpenLetter: () => void;
  openedGiftsCount: number;
  totalGifts: number;
  onResetOpenedGifts: () => void;
  onUploadNextPhoto: (file: File) => void;
  onOpenAdmin: () => void;
  dockOpen: boolean;
  onToggleDock: () => void;
  giftToast: string | null;
}

export const TreeOverlay: React.FC<TreeOverlayProps> = ({
  isMusicPlaying,
  onToggleMusic,
  activeTrackTitle,
  autoRotate,
  onToggleAutoRotate,
  scattered,
  onToggleScatter,
  onResetCamera,
  onOpenSurprise,
  onOpenLetter,
  openedGiftsCount,
  totalGifts,
  onResetOpenedGifts,
  onUploadNextPhoto,
  onOpenAdmin,
  dockOpen,
  onToggleDock,
  giftToast,
}) => {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadNextPhoto(file);
    }
    e.target.value = '';
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Row: Discreet Customization Toggle (left) & Music Control (right, matching reference) */}
      <div className="flex w-full items-start justify-between gap-3">
        <button
          type="button"
          onClick={onToggleDock}
          aria-expanded={dockOpen}
          className="pointer-events-auto flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-[#101420]/90 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Ẩn tùy chỉnh</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Tùy chỉnh</span>
            </>
          )}
        </button>

        <div className="pointer-events-auto flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={onToggleMusic}
            aria-pressed={isMusicPlaying}
            aria-label={isMusicPlaying ? 'Tạm dừng nhạc Giáng Sinh' : 'Phát nhạc Giáng Sinh'}
            title={activeTrackTitle ? `Nhạc hệ thống: ${activeTrackTitle}` : 'Hộp nhạc Giáng Sinh mặc định'}
            className="flex h-10 items-center gap-2 rounded-full border border-amber-400/55 bg-[#12151f]/90 px-4 text-sm font-medium text-amber-300 transition-colors hover:border-amber-300 hover:bg-[#1a1f2e] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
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
          {activeTrackTitle && (
            <div className="flex max-w-[210px] items-center gap-1.5 rounded-full border border-amber-400/25 bg-[#0c101b]/90 px-2.5 py-0.5 text-[11px] text-amber-200/90">
              <Music2 className="h-3 w-3 shrink-0 text-amber-300" />
              <span className="truncate">{activeTrackTitle}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Center: Gift Toast, Optional Expanded Dock, & Glowing Merry Christmas Banner */}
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
            </button>

            {openedGiftsCount > 0 && (
              <button
                type="button"
                onClick={onResetOpenedGifts}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 tabular-nums"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Đóng lại quà ({openedGiftsCount}/{totalGifts})</span>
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
            </button>

            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              onChange={handleUpload}
              className="hidden"
              aria-label="Treo thêm ảnh kỷ niệm lên cây thông"
            />
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/40 hover:bg-white/10 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Treo ảnh của bạn</span>
            </button>

            <button
              type="button"
              onClick={onResetCamera}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Góc nhìn gốc</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Quản trị nhạc</span>
            </button>
          </div>
        )}

        {/* Signature Merry Christmas Glowing Banner (matching reference bottom position) */}
        <button
          type="button"
          onClick={onOpenSurprise}
          aria-label="Merry Christmas — Chạm vào ảnh hoặc hộp quà để xem điều bất ngờ"
          className="pointer-events-auto merry-card-glow group w-full max-w-[365px] rounded-2xl border-2 border-[#ff6a1a] bg-[#08070a]/92 px-6 py-2.5 text-center transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <div className="font-display merry-glow-title text-xl font-extrabold tracking-[0.14em] text-[#ff6f28] sm:text-2xl">
            MERRY CHRISTMAS
          </div>
          <div className="mt-0.5 text-xs font-medium text-amber-100/95 sm:text-[13px]">
            Chạm vào ảnh hoặc hộp quà để mở bất ngờ!
          </div>
        </button>
      </div>
    </div>
  );
};

