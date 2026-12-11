import { DEFAULT_CLIENT_MUSIC_STATE, type SystemMusicState } from '../types/music';
import { getMediaBlob } from '../utils/mediaStorage';

/**
 * Procedural Web Audio API Christmas Music Box ("We Wish You a Merry Christmas" & "Jingle Bells").
 * Also supports live-synced custom audio files configured from /admin.
 */

interface NoteStep {
  freq: number;
  bass?: number;
  beats: number;
}

// Note frequencies in Hz
const N = {
  R: 0,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
};

// Festive medley: Jingle Bells chorus + We Wish You a Merry Christmas
const CHRISTMAS_MELODY: NoteStep[] = [
  // Jingle Bells chorus
  { freq: N.E5, bass: N.C3, beats: 1 },
  { freq: N.E5, beats: 1 },
  { freq: N.E5, bass: N.G3, beats: 2 },
  { freq: N.E5, bass: N.C3, beats: 1 },
  { freq: N.E5, beats: 1 },
  { freq: N.E5, bass: N.G3, beats: 2 },
  { freq: N.E5, bass: N.C3, beats: 1 },
  { freq: N.G5, beats: 1 },
  { freq: N.C5, bass: N.E3, beats: 1.5 },
  { freq: N.D5, beats: 0.5 },
  { freq: N.E5, bass: N.C3, beats: 4 },

  { freq: N.F5, bass: N.F3, beats: 1 },
  { freq: N.F5, beats: 1 },
  { freq: N.F5, bass: N.C3, beats: 1.5 },
  { freq: N.F5, beats: 0.5 },
  { freq: N.F5, bass: N.C3, beats: 1 },
  { freq: N.E5, beats: 1 },
  { freq: N.E5, bass: N.G3, beats: 1 },
  { freq: N.E5, beats: 0.5 },
  { freq: N.E5, beats: 0.5 },
  { freq: N.E5, bass: N.D3, beats: 1 },
  { freq: N.D5, beats: 1 },
  { freq: N.D5, bass: N.G3, beats: 1 },
  { freq: N.E5, beats: 1 },
  { freq: N.D5, bass: N.G3, beats: 2 },
  { freq: N.G5, bass: N.G3, beats: 2 },

  // We Wish You a Merry Christmas
  { freq: N.G4, bass: N.C3, beats: 1 },
  { freq: N.C5, bass: N.C3, beats: 1 },
  { freq: N.C5, beats: 0.5 },
  { freq: N.D5, beats: 0.5 },
  { freq: N.C5, beats: 0.5 },
  { freq: N.B4, beats: 0.5 },
  { freq: N.A4, bass: N.F3, beats: 1 },
  { freq: N.A4, beats: 1 },
  { freq: N.A4, beats: 1 },
  { freq: N.D5, bass: N.G3, beats: 1 },
  { freq: N.D5, beats: 0.5 },
  { freq: N.E5, beats: 0.5 },
  { freq: N.D5, beats: 0.5 },
  { freq: N.C5, beats: 0.5 },
  { freq: N.B4, bass: N.E3, beats: 1 },
  { freq: N.G4, beats: 1 },
  { freq: N.G4, beats: 1 },
  { freq: N.E5, bass: N.A3, beats: 1 },
  { freq: N.E5, beats: 0.5 },
  { freq: N.F5, beats: 0.5 },
  { freq: N.E5, beats: 0.5 },
  { freq: N.D5, beats: 0.5 },
  { freq: N.C5, bass: N.F3, beats: 1 },
  { freq: N.A4, beats: 1 },
  { freq: N.G4, bass: N.G3, beats: 0.5 },
  { freq: N.G4, beats: 0.5 },
  { freq: N.A4, bass: N.F3, beats: 1 },
  { freq: N.D5, bass: N.G3, beats: 1 },
  { freq: N.B4, beats: 1 },
  { freq: N.C5, bass: N.C3, beats: 3 },
];

export class ChristmasAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private loadedTrackKey: string | null = null;
  private loadSeq = 0;
  private systemState: SystemMusicState = { ...DEFAULT_CLIENT_MUSIC_STATE };
  private isPlaying = false;
  private stepIndex = 0;
  private timerId: number | null = null;
  private readonly beatSeconds = 0.36;
  private onPlaybackChange?: (playing: boolean) => void;

  constructor(onPlaybackChange?: (playing: boolean) => void) {
    this.onPlaybackChange = onPlaybackChange;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.32 * this.systemState.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.addEventListener('ended', this.handleCustomTrackEnded);
      this.audioEl.addEventListener('error', this.handleCustomTrackError);
    }
    return this.audioEl;
  }

  private revokeActiveObjectUrl() {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  private handleCustomTrackEnded = () => {
    if (!this.systemState.loop) {
      this.isPlaying = false;
      this.onPlaybackChange?.(false);
    }
  };

  private handleCustomTrackError = () => {
    // Graceful fallback to built-in Christmas Music Box synth if remote audio stream fails
    if (!this.isPlaying) return;
    const ctx = this.ensureContext();
    if (ctx && this.timerId === null) {
      this.scheduleNext();
    }
  };

  private stopSynthTimer() {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private playBellNote(freq: number, durationSec: number, gainLevel: number, isBass = false) {
    if (!this.ctx || !this.masterGain || freq <= 0) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const noteGain = this.ctx.createGain();
    const overtoneGain = this.ctx.createGain();

    osc.type = isBass ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * (isBass ? 2 : 3), now);

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(durationSec * 1.35, 0.35));

    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.exponentialRampToValueAtTime(gainLevel * 0.22, now + 0.01);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(durationSec * 0.55, 0.16));

    osc.connect(noteGain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(noteGain);
    noteGain.connect(this.masterGain);

    const stopAt = now + Math.max(durationSec * 1.45, 0.42);
    osc.start(now);
    overtone.start(now);
    osc.stop(stopAt);
    overtone.stop(stopAt);
  }

  private scheduleNext() {
    if (!this.isPlaying || this.isCustomActive()) return;
    const step = CHRISTMAS_MELODY[this.stepIndex];
    const duration = step.beats * this.beatSeconds;

    if (step.freq > 0) {
      this.playBellNote(step.freq, duration, 0.45, false);
    }
    if (step.bass) {
      this.playBellNote(step.bass, duration * 1.6, 0.22, true);
    }

    this.stepIndex = (this.stepIndex + 1) % CHRISTMAS_MELODY.length;
    this.timerId = window.setTimeout(() => this.scheduleNext(), duration * 1000);
  }

  private isCustomActive(): boolean {
    return (
      this.systemState.mode === 'custom' &&
      typeof this.systemState.activeTrackId === 'string' &&
      this.systemState.activeTrackId.length > 0
    );
  }

  private startCustomTrack(): void {
    const audio = this.ensureAudioElement();
    if (!audio || !this.systemState.activeTrackId) return;

    const activeTrack = this.systemState.tracks.find(
      (t) => t.id === this.systemState.activeTrackId,
    );
    const trackUrl =
      activeTrack?.source === 'url' && activeTrack.externalUrl
        ? activeTrack.externalUrl
        : `/api/music/audio/${encodeURIComponent(this.systemState.activeTrackId)}?v=${this.systemState.version}`;

    const trackKey = `${this.systemState.activeTrackId}:${this.systemState.version}`;
    audio.loop = this.systemState.loop;
    audio.volume = Math.max(0, Math.min(1, this.systemState.volume));

    const playNow = () => {
      if (!this.isPlaying || !this.audioEl) return;
      const playPromise = this.audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore browser autoplay rejection; user can press Play Music directly
        });
      }
    };

    if (this.loadedTrackKey === trackKey) {
      playNow();
      return;
    }

    this.loadedTrackKey = trackKey;
    const currentSeq = ++this.loadSeq;

    // Check IndexedDB cache first (instant 0ms playback on uploader's device, adapted from upload-audio.js)
    const cacheKeys = [
      activeTrack?.externalUrl || '',
      `track:${this.systemState.activeTrackId}`,
      trackUrl,
    ].filter(Boolean);

    void (async () => {
      let cachedBlob: Blob | null = null;
      for (const key of cacheKeys) {
        cachedBlob = await getMediaBlob(key);
        if (cachedBlob) break;
      }
      if (currentSeq !== this.loadSeq || !this.audioEl) return;

      this.revokeActiveObjectUrl();
      if (cachedBlob) {
        this.activeObjectUrl = URL.createObjectURL(cachedBlob);
        this.audioEl.src = this.activeObjectUrl;
      } else {
        this.audioEl.src = trackUrl;
      }
      this.audioEl.load();
      playNow();
    })();
  }

  /**
   * Synchronizes system music settings from /admin immediately.
   * If playback is already active, seamlessly switches source, track, loop, or volume right away.
   */
  public applySystemState(nextState: SystemMusicState): void {
    const prevMode = this.systemState.mode;
    const prevTrack = this.systemState.activeTrackId;
    this.systemState = nextState;

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.32 * nextState.volume, this.ctx.currentTime, 0.04);
    }

    if (this.audioEl) {
      this.audioEl.volume = Math.max(0, Math.min(1, nextState.volume));
      this.audioEl.loop = nextState.loop;
    }

    if (!this.isPlaying) {
      // Pre-clear cached key so next play uses the newly selected track
      if (prevTrack !== nextState.activeTrackId || prevMode !== nextState.mode) {
        this.loadedTrackKey = null;
      }
      return;
    }

    if (this.isCustomActive()) {
      this.stopSynthTimer();
      if (prevMode !== 'custom' || prevTrack !== nextState.activeTrackId) {
        this.startCustomTrack();
      }
    } else {
      if (this.audioEl) {
        this.audioEl.pause();
      }
      if (prevMode === 'custom' || this.timerId === null) {
        const ctx = this.ensureContext();
        if (ctx) {
          this.stopSynthTimer();
          this.scheduleNext();
        }
      }
    }
  }

  public play(): boolean {
    this.isPlaying = true;
    if (this.isCustomActive()) {
      this.stopSynthTimer();
      this.startCustomTrack();
      this.onPlaybackChange?.(true);
      return true;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      this.isPlaying = false;
      return false;
    }
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.stopSynthTimer();
    this.scheduleNext();
    this.onPlaybackChange?.(true);
    return true;
  }

  public pause(): void {
    this.isPlaying = false;
    this.stopSynthTimer();
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.onPlaybackChange?.(false);
  }

  public toggle(): boolean {
    if (this.isPlaying) {
      this.pause();
      return false;
    }
    return this.play();
  }

  /**
   * Short celebratory chime when opening a surprise photo or tapping a gift box.
   */
  public playSparkleChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [N.C5, N.E5, N.G5].forEach((freq, idx) => {
      window.setTimeout(() => {
        this.playBellNote(freq, 0.4, 0.22, false);
      }, idx * 55);
    });
  }

  /**
   * Fairy-tale ascending celesta arpeggio when a beam of light lifts out of an opened gift box.
   */
  public playFairyRevealChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sparkleNotes = [N.C4, N.E4, N.G4, N.B4, N.C5, N.E5, N.G5, N.C5 * 2];
    sparkleNotes.forEach((freq, idx) => {
      window.setTimeout(() => {
        this.playBellNote(freq, 0.55, 0.18 + idx * 0.015, false);
      }, idx * 52);
    });
  }

  /**
   * Sweeping storybook harp & celesta fanfare when the fairy star unlocks the Christmas portal.
   */
  public playFairyPortalChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const portalNotes = [
      { freq: N.G4, delay: 0, gain: 0.2 },
      { freq: N.B4, delay: 110, gain: 0.22 },
      { freq: N.D5, delay: 220, gain: 0.24 },
      { freq: N.G5, delay: 340, gain: 0.26 },
      // Keyhole impact shimmer
      { freq: N.C5, delay: 980, gain: 0.28 },
      { freq: N.E5, delay: 1080, gain: 0.28 },
      { freq: N.G5, delay: 1180, gain: 0.3 },
      { freq: N.C5 * 2, delay: 1320, gain: 0.24 },
    ];
    portalNotes.forEach((note) => {
      window.setTimeout(() => {
        this.playBellNote(note.freq, 0.85, note.gain, false);
      }, note.delay);
    });
  }

  public dispose(): void {
    this.pause();
    this.revokeActiveObjectUrl();
    if (this.audioEl) {
      this.audioEl.removeEventListener('ended', this.handleCustomTrackEnded);
      this.audioEl.removeEventListener('error', this.handleCustomTrackError);
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

