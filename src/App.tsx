import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChristmasTreeScene, type GiftSelectionEvent } from './tree/ChristmasTreeScene';
import { ChristmasAudioEngine } from './tree/christmasAudio';
import { DEFAULT_GIFT_LETTERS } from './tree/treeMath';
import {
  createTextureFromImageFile,
  type MemoryItem,
} from './tree/proceduralTextures';
import {
  DEFAULT_CLIENT_MUSIC_STATE,
  type SystemMusicState,
} from './types/music';
import { TreeOverlay } from './components/TreeOverlay';
import { SurpriseModal } from './components/SurpriseModal';
import { GiftLetterModal } from './components/GiftLetterModal';
import { FairyLightReveal } from './components/FairyLightReveal';
import { AdminPage } from './components/AdminPage';
import { getMediaRecordsByPrefix, saveMediaBlob } from './utils/mediaStorage';
import { compressImageFile } from './utils/mediaUpload';

const TREE_PHOTO_IDB_PREFIX = 'tree_photo_slot_';

interface FairyRevealState {
  key: number;
  letterIndex: number;
  originX: number;
  originY: number;
}

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChristmasTreeScene | null>(null);
  const audioRef = useRef<ChristmasAudioEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const nextUploadSlotRef = useRef<number>(0);

  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  // Admin session token lives strictly in React memory (never persisted to localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);

  const [systemMusic, setSystemMusic] = useState<SystemMusicState>(DEFAULT_CLIENT_MUSIC_STATE);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);
  const [activeLetterIndex, setActiveLetterIndex] = useState<number | null>(null);
  const [fairyReveal, setFairyReveal] = useState<FairyRevealState | null>(null);
  const [openedGiftsCount, setOpenedGiftsCount] = useState(0);
  const [totalGifts, setTotalGifts] = useState(42);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [scattered, setScattered] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const [giftToast, setGiftToast] = useState<string | null>(null);
  const [webglError, setWebglError] = useState(false);

  const onAdminRoute = isAdminPath(pathname);

  const navigate = useCallback((nextPath: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const showGiftToast = useCallback((message: string) => {
    setGiftToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setGiftToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const applySyncedMusicState = useCallback((nextState: SystemMusicState) => {
    setSystemMusic(nextState);
    audioRef.current?.applySystemState(nextState);
  }, []);

  // Initialize audio engine once and subscribe to server-sent events + BroadcastChannel for instant music sync
  useEffect(() => {
    const audio = new ChristmasAudioEngine((playing) => {
      setIsMusicPlaying(playing);
    });
    audioRef.current = audio;

    let cancelled = false;
    const syncLatestState = () => {
      void fetch('/api/music/state', { cache: 'no-store' })
        .then((res) => (res.ok ? (res.json() as Promise<SystemMusicState>) : null))
        .then((state) => {
          if (!cancelled && state) {
            applySyncedMusicState(state);
          }
        })
        .catch(() => {
          // Fallback to default synth music if API unreachable
        });
    };
    syncLatestState();

    let eventSource: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      eventSource = new EventSource('/api/music/events');
      eventSource.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as SystemMusicState;
          if (parsed && typeof parsed.mode === 'string') {
            applySyncedMusicState(parsed);
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };
    }

    // Gentle fallback poll keeps sync reliable on serverless hosts (e.g. Vercel) if SSE disconnects
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncLatestState();
      }
    }, 12000);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('christmas-music-sync');
      channel.onmessage = (ev) => {
        const parsed = ev.data as SystemMusicState | undefined;
        if (parsed && typeof parsed.mode === 'string') {
          applySyncedMusicState(parsed);
        }
      };
    }

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      eventSource?.close();
      channel?.close();
      audio.dispose();
      audioRef.current = null;
    };
  }, [applySyncedMusicState]);

  const handleAdminMusicChange = useCallback(
    (nextState: SystemMusicState) => {
      applySyncedMusicState(nextState);
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel('christmas-music-sync');
          ch.postMessage(nextState);
          ch.close();
        } catch {
          // Ignore if BroadcastChannel unavailable
        }
      }
    },
    [applySyncedMusicState],
  );

  const callbacksRef = useRef({
    onMemoriesReady: (items: MemoryItem[]) => {
      setMemories(items);
      // Restore previously uploaded custom tree photos from IndexedDB (inspired by upload-audio.js)
      void getMediaRecordsByPrefix(TREE_PHOTO_IDB_PREFIX).then(async (records) => {
        for (const rec of records) {
          const slotIdx = Number.parseInt(rec.id.slice(TREE_PHOTO_IDB_PREFIX.length), 10);
          if (!Number.isInteger(slotIdx) || slotIdx < 0 || slotIdx >= items.length) continue;
          try {
            const { texture, dataUrl } = await createTextureFromImageFile(rec.blob, 4);
            sceneRef.current?.updatePhotoTexture(slotIdx, texture);
            setMemories((prev) =>
              prev.map((item, idx) =>
                idx === slotIdx
                  ? {
                      ...item,
                      title: 'Kỷ Niệm Giáng Sinh Của Bạn',
                      dateLabel: 'Ảnh đã lưu trên thiết bị',
                      dataUrl,
                    }
                  : item,
              ),
            );
          } catch {
            // Skip corrupted cached photo
          }
        }
      });
    },
    onSelectPhoto: (idx: number) => {
      audioRef.current?.playSparkleChime();
      setFairyReveal(null);
      setActiveLetterIndex(null);
      setActivePhotoIndex(idx);
    },
    onSelectGift: (evt: GiftSelectionEvent) => {
      audioRef.current?.playFairyRevealChime();
      setActivePhotoIndex(null);
      setActiveLetterIndex(null);
      setOpenedGiftsCount(evt.openedCount);
      setTotalGifts(evt.totalGifts);
      setFairyReveal({
        key: Date.now(),
        letterIndex: evt.letterIndex,
        originX: evt.screenX,
        originY: evt.screenY,
      });
    },
    onWebGLContextLost: () => setWebglError(true),
  });

  const handleFairyRevealComplete = useCallback(() => {
    setFairyReveal((current) => {
      if (current) {
        setActiveLetterIndex(current.letterIndex);
      }
      return null;
    });
  }, []);

  // Mount Three.js WebGL scene when on the primary 3D tree route
  useEffect(() => {
    if (onAdminRoute) return;
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    setWebglError(false);
    setOpenedGiftsCount(0);

    try {
      const treeScene = new ChristmasTreeScene(mountEl, {
        onMemoriesReady: (items) => callbacksRef.current.onMemoriesReady(items),
        onSelectPhoto: (idx) => callbacksRef.current.onSelectPhoto(idx),
        onSelectGift: (evt) => callbacksRef.current.onSelectGift(evt),
        onWebGLContextLost: () => callbacksRef.current.onWebGLContextLost(),
      });
      treeScene.setAutoRotate(autoRotate);
      treeScene.setScattered(scattered);
      sceneRef.current = treeScene;
    } catch {
      setWebglError(true);
    }

    const handleKeyShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'h' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyShortcut);

    return () => {
      window.removeEventListener('keydown', handleKeyShortcut);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // Intentionally mount/unmount WebGL only when toggling between / and /admin
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onAdminRoute]);

  const handleToggleMusic = useCallback(() => {
    const playing = audioRef.current?.toggle() ?? false;
    setIsMusicPlaying(playing);
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((prev) => {
      const next = !prev;
      sceneRef.current?.setAutoRotate(next);
      return next;
    });
  }, []);

  const handleToggleScatter = useCallback(() => {
    setScattered((prev) => {
      const next = !prev;
      sceneRef.current?.setScattered(next);
      audioRef.current?.playSparkleChime();
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    sceneRef.current?.resetCamera();
  }, []);

  const handleOpenSurprise = useCallback(() => {
    if (memories.length === 0) return;
    audioRef.current?.playSparkleChime();
    setActiveLetterIndex(null);
    setActivePhotoIndex((prev) => (prev === null ? 0 : (prev + 1) % memories.length));
  }, [memories.length]);

  const handleOpenNextGift = useCallback(() => {
    sceneRef.current?.openNextUnopenedGift();
  }, []);

  const handleResetOpenedGifts = useCallback(() => {
    sceneRef.current?.resetOpenedGifts();
    setOpenedGiftsCount(0);
    audioRef.current?.playSparkleChime();
    showGiftToast('Đã đóng lại toàn bộ hộp quà để bạn mở lại từ đầu!');
  }, [showGiftToast]);

  const handleUploadPhoto = useCallback(
    async (slotIndex: number, file: File) => {
      try {
        // Compress large camera photos client-side first (adapted from compressImageToJpeg in upload-audio.js)
        const compressed = await compressImageFile(file, 900, 0.82);
        const { texture, dataUrl, framedBlob } = await createTextureFromImageFile(
          compressed.blob,
          4,
        );
        sceneRef.current?.updatePhotoTexture(slotIndex, texture);
        void saveMediaBlob(`${TREE_PHOTO_IDB_PREFIX}${slotIndex}`, framedBlob, file.name);
        setMemories((prev) =>
          prev.map((item, idx) =>
            idx === slotIndex
              ? {
                  ...item,
                  title: 'Kỷ Niệm Giáng Sinh Của Bạn',
                  dateLabel: 'Ảnh vừa treo lên cây thông',
                  dataUrl,
                }
              : item,
          ),
        );
        audioRef.current?.playSparkleChime();
        showGiftToast(`Đã nén & lưu ảnh lên khung số ${slotIndex + 1}!`);
      } catch {
        showGiftToast('Không thể tải ảnh này, vui lòng chọn tệp ảnh khác.');
      }
    },
    [showGiftToast],
  );

  const handleUploadNextPhoto = useCallback(
    (file: File) => {
      const slot = nextUploadSlotRef.current % Math.max(1, memories.length);
      nextUploadSlotRef.current = slot + 1;
      void handleUploadPhoto(slot, file);
    },
    [handleUploadPhoto, memories.length],
  );

  const activeTrackTitle = useMemo(() => {
    if (systemMusic.mode !== 'custom' || !systemMusic.activeTrackId) return null;
    return systemMusic.tracks.find((t) => t.id === systemMusic.activeTrackId)?.title ?? null;
  }, [systemMusic]);

  if (onAdminRoute) {
    return (
      <AdminPage
        systemMusic={systemMusic}
        adminToken={adminToken}
        adminUsername={adminUsername}
        onAuthChange={(token, user) => {
          setAdminToken(token);
          setAdminUsername(user);
        }}
        onMusicStateChange={handleAdminMusicChange}
        onBackToTree={() => navigate('/')}
      />
    );
  }

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#02040a]"
      data-music={isMusicPlaying ? 'playing' : 'paused'}
      data-music-mode={systemMusic.mode}
      data-opened-gifts={String(openedGiftsCount)}
      data-fairy-reveal={fairyReveal ? 'active' : 'idle'}
      data-scatter={scattered ? 'scattered' : 'tree'}
      data-modal={activePhotoIndex !== null ? 'open' : 'closed'}
      data-letter={activeLetterIndex !== null ? 'open' : 'closed'}
    >
      {/* Isolated WebGL canvas mount node outside sibling HUD overlays */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Khung cảnh cây thông Noel 3D tương tác"
      />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#02040a] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-amber-400/40 bg-[#0d1322] p-6">
            <h1 className="font-display text-xl font-bold text-amber-300">
              Không thể khởi tạo đồ họa 3D
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Trình duyệt của bạn chưa bật WebGL hoặc ngữ cảnh đồ họa vừa bị gián đoạn. Hãy tải lại trang để thử lại.
            </p>
          </div>
        </div>
      )}

      <TreeOverlay
        isMusicPlaying={isMusicPlaying}
        onToggleMusic={handleToggleMusic}
        activeTrackTitle={activeTrackTitle}
        autoRotate={autoRotate}
        onToggleAutoRotate={handleToggleAutoRotate}
        scattered={scattered}
        onToggleScatter={handleToggleScatter}
        onResetCamera={handleResetCamera}
        onOpenSurprise={handleOpenSurprise}
        onOpenLetter={handleOpenNextGift}
        openedGiftsCount={openedGiftsCount}
        totalGifts={totalGifts}
        onResetOpenedGifts={handleResetOpenedGifts}
        onUploadNextPhoto={handleUploadNextPhoto}
        onOpenAdmin={() => navigate('/admin')}
        dockOpen={dockOpen}
        onToggleDock={() => setDockOpen((prev) => !prev)}
        giftToast={giftToast}
      />

      <SurpriseModal
        memories={memories}
        activeIndex={activePhotoIndex}
        onClose={() => setActivePhotoIndex(null)}
        onChangeIndex={(nextIdx) => setActivePhotoIndex(nextIdx)}
        onUploadPhoto={(slotIdx, file) => void handleUploadPhoto(slotIdx, file)}
      />

      {fairyReveal && (
        <FairyLightReveal
          key={fairyReveal.key}
          originX={fairyReveal.originX}
          originY={fairyReveal.originY}
          onComplete={handleFairyRevealComplete}
        />
      )}

      <GiftLetterModal
        letters={DEFAULT_GIFT_LETTERS}
        activeIndex={activeLetterIndex}
        openedCount={openedGiftsCount}
        totalGifts={totalGifts}
        onClose={() => setActiveLetterIndex(null)}
      />
    </main>
  );
}
