import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react';
import type { MemoryItem } from '../tree/proceduralTextures';

interface SurpriseModalProps {
  memories: MemoryItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onUploadPhoto: (slotIndex: number, file: File) => void;
}

export const SurpriseModal: React.FC<SurpriseModalProps> = ({
  memories,
  activeIndex,
  onClose,
  onChangeIndex,
  onUploadPhoto,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        onChangeIndex((activeIndex + 1) % memories.length);
      }
      if (e.key === 'ArrowLeft') {
        onChangeIndex((activeIndex - 1 + memories.length) % memories.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, memories.length, onClose, onChangeIndex]);

  if (activeIndex === null || !memories[activeIndex]) return null;
  const active = memories[activeIndex];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPhoto(activeIndex, file);
    }
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="surprise-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-400/45 bg-[#0c111e] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs text-amber-200/80">
            <span>Khung ảnh {activeIndex + 1} / {memories.length}</span>
            <span aria-hidden="true">·</span>
            <span>{active.dateLabel}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp quà ảnh"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="overflow-hidden rounded-xl border border-amber-400/50 bg-[#050811]">
            <img
              src={active.dataUrl}
              alt={active.title}
              referrerPolicy="no-referrer"
              className="aspect-square w-full object-cover"
            />
          </div>

          <div className="mt-4 text-center">
            <h2
              id="surprise-modal-title"
              className="font-display text-xl font-bold tracking-wide text-amber-300"
            >
              {active.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              {active.wish}
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex - 1 + memories.length) % memories.length)}
              aria-label="Xem ảnh trước"
              className="flex h-10 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-medium text-slate-100 transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Trước</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Tải ảnh của bạn lên khung này"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3.5 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <ImagePlus className="h-4 w-4" />
              <span>Thay ảnh của bạn</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex + 1) % memories.length)}
              aria-label="Xem ảnh tiếp theo"
              className="flex h-10 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 text-sm font-medium text-slate-100 transition-colors hover:bg-white/15 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <span>Sau</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
