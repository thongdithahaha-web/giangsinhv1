import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveRuntimeDataDir } from './authStore.js';

export interface MusicTrackMeta {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  source?: 'file' | 'url';
  externalUrl?: string;
  provider?: 'kappa' | 'tmpfiles' | 'url';
}

export interface SystemMusicState {
  mode: 'synth' | 'custom';
  activeTrackId: string | null;
  volume: number;
  loop: boolean;
  tracks: MusicTrackMeta[];
  version: number;
  updatedAt: string;
}

export const MAX_AUDIO_BYTES = 60 * 1024 * 1024; // 60 MB
export const MAX_CHUNK_BYTES = 3 * 1024 * 1024; // 3 MB per chunk (safe under Vercel 4.5MB limit)

const ALLOWED_AUDIO_TYPES: Record<string, { ext: string; mime: string }> = {
  'audio/mpeg': { ext: '.mp3', mime: 'audio/mpeg' },
  'audio/mp3': { ext: '.mp3', mime: 'audio/mpeg' },
  'audio/wav': { ext: '.wav', mime: 'audio/wav' },
  'audio/wave': { ext: '.wav', mime: 'audio/wav' },
  'audio/x-wav': { ext: '.wav', mime: 'audio/wav' },
  'audio/ogg': { ext: '.ogg', mime: 'audio/ogg' },
  'audio/mp4': { ext: '.m4a', mime: 'audio/mp4' },
  'audio/x-m4a': { ext: '.m4a', mime: 'audio/mp4' },
  'audio/m4a': { ext: '.m4a', mime: 'audio/mp4' },
  'audio/aac': { ext: '.aac', mime: 'audio/aac' },
  'audio/flac': { ext: '.flac', mime: 'audio/flac' },
  'audio/x-flac': { ext: '.flac', mime: 'audio/flac' },
  'audio/webm': { ext: '.webm', mime: 'audio/webm' },
};

const ALLOWED_EXTENSIONS: Record<string, { ext: string; mime: string }> = {
  '.mp3': { ext: '.mp3', mime: 'audio/mpeg' },
  '.wav': { ext: '.wav', mime: 'audio/wav' },
  '.ogg': { ext: '.ogg', mime: 'audio/ogg' },
  '.m4a': { ext: '.m4a', mime: 'audio/mp4' },
  '.mp4': { ext: '.m4a', mime: 'audio/mp4' },
  '.aac': { ext: '.aac', mime: 'audio/aac' },
  '.flac': { ext: '.flac', mime: 'audio/flac' },
  '.webm': { ext: '.webm', mime: 'audio/webm' },
};

/**
 * Validates audio buffer magic bytes so non-audio payloads cannot be uploaded.
 */
export function hasValidAudioSignature(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  // ID3 tag (MP3)
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true;
  // MPEG ADTS / MP3 frame sync (0xFF 0xE0..0xFF)
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;
  // RIFF....WAVE (WAV)
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x41 &&
    buf[10] === 0x56 &&
    buf[11] === 0x45
  ) {
    return true;
  }
  // OggS (OGG)
  if (buf[0] === 0x4f && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) return true;
  // fLaC (FLAC)
  if (buf[0] === 0x66 && buf[1] === 0x4c && buf[2] === 0x61 && buf[3] === 0x43) return true;
  // ISO BMFF ftyp (M4A / MP4 audio)
  if (
    buf.length >= 8 &&
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    return true;
  }
  // EBML (WebM / Matroska audio)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;

  return false;
}

export function resolveAudioFormat(
  contentType: string | undefined,
  originalName: string | undefined,
): { ext: string; mime: string } | null {
  const cleanMime = (contentType || '').split(';')[0].trim().toLowerCase();
  if (cleanMime && ALLOWED_AUDIO_TYPES[cleanMime]) {
    return ALLOWED_AUDIO_TYPES[cleanMime];
  }
  const ext = path.extname(originalName || '').toLowerCase();
  if (ext && ALLOWED_EXTENSIONS[ext]) {
    return ALLOWED_EXTENSIONS[ext];
  }
  return null;
}

export function sanitizeTrackTitle(rawTitle: string, fallbackName: string): string {
  const base =
    (rawTitle || '').trim() ||
    path.basename(fallbackName || 'Nhạc Giáng Sinh', path.extname(fallbackName || ''));
  const cleaned = base.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Nhạc Giáng Sinh').slice(0, 80);
}

/**
 * Ensures resolved file path remains strictly confined inside targetDir.
 */
export function resolveSafeUploadPath(targetDir: string, fileName: string): string | null {
  if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    return null;
  }
  const baseDir = path.resolve(targetDir);
  const target = path.resolve(baseDir, fileName);
  if (!target.startsWith(baseDir + path.sep)) {
    return null;
  }
  return target;
}

/**
 * Validates external direct audio URLs (rejects non-HTTP(S), embedded credentials, and private/localhost hosts).
 */
export function validateExternalAudioUrl(rawUrl: string): string | null {
  let trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) return null;
  const embeddedProto = trimmed.match(/^(?:\.\.?\/|\/)+(https?:\/\/.+)$/i);
  if (embeddedProto) {
    trimmed = embeddedProto[1];
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    if (host === 'tmpfiles.org' || host === 'www.tmpfiles.org') {
      parsed.protocol = 'https:';
      parsed.hostname = 'tmpfiles.org';
      if (!parsed.pathname.startsWith('/dl/')) {
        parsed.pathname = `/dl${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}`;
      }
    } else if (host === 'kappa.lol' || host.endsWith('.kappa.lol')) {
      parsed.protocol = 'https:';
    } else if (host === 'www.dropbox.com' || host === 'dropbox.com') {
      parsed.protocol = 'https:';
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function isSafeUploadId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id);
}

export class MusicStore {
  private readonly dataDir: string;
  private readonly uploadsDir: string;
  private readonly chunksDir: string;
  private readonly configPath: string;
  private state: SystemMusicState;

  constructor(dataDir?: string) {
    this.dataDir = resolveRuntimeDataDir(dataDir);
    this.uploadsDir = path.resolve(this.dataDir, 'uploads');
    this.chunksDir = path.resolve(this.dataDir, 'chunks');
    this.configPath = path.resolve(this.dataDir, 'music-config.json');

    fs.mkdirSync(this.uploadsDir, { recursive: true });
    fs.mkdirSync(this.chunksDir, { recursive: true });
    this.state = this.loadState();
  }

  private defaultState(): SystemMusicState {
    return {
      mode: 'synth',
      activeTrackId: null,
      volume: 0.75,
      loop: true,
      tracks: [],
      version: Date.now(),
      updatedAt: new Date().toISOString(),
    };
  }

  private loadState(): SystemMusicState {
    try {
      if (!fs.existsSync(this.configPath)) {
        return this.defaultState();
      }
      const raw = JSON.parse(fs.readFileSync(this.configPath, 'utf8')) as Partial<SystemMusicState>;
      const tracks = Array.isArray(raw.tracks)
        ? raw.tracks.filter((t) => {
            if (!t || typeof t.id !== 'string') return false;
            if (t.source === 'url') {
              return typeof t.externalUrl === 'string' && validateExternalAudioUrl(t.externalUrl) !== null;
            }
            if (typeof t.fileName !== 'string') return false;
            const resolved = resolveSafeUploadPath(this.uploadsDir, t.fileName);
            return resolved !== null && fs.existsSync(resolved);
          })
        : [];

      const activeTrackExists =
        typeof raw.activeTrackId === 'string' && tracks.some((t) => t.id === raw.activeTrackId);

      return {
        mode: raw.mode === 'custom' && activeTrackExists ? 'custom' : 'synth',
        activeTrackId: activeTrackExists ? raw.activeTrackId! : null,
        volume: typeof raw.volume === 'number' ? Math.max(0, Math.min(1, raw.volume)) : 0.75,
        loop: typeof raw.loop === 'boolean' ? raw.loop : true,
        tracks,
        version: typeof raw.version === 'number' ? raw.version : Date.now(),
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      };
    } catch {
      return this.defaultState();
    }
  }

  private saveState(): void {
    this.state.version = Date.now();
    this.state.updatedAt = new Date().toISOString();
    fs.writeFileSync(this.configPath, JSON.stringify(this.state, null, 2), 'utf8');
  }

  public getState(): SystemMusicState {
    return {
      ...this.state,
      tracks: this.state.tracks.map((t) => ({ ...t })),
    };
  }

  public saveUploadedTrack(params: {
    buffer: Buffer;
    contentType?: string;
    originalName?: string;
    title?: string;
    activateNow?: boolean;
  }): { ok: true; track: MusicTrackMeta; state: SystemMusicState } | { ok: false; error: string } {
    if (!params.buffer || params.buffer.length === 0) {
      return { ok: false, error: 'Tệp nhạc trống.' };
    }
    if (params.buffer.length > MAX_AUDIO_BYTES) {
      return { ok: false, error: 'Tệp nhạc vượt quá giới hạn 60MB.' };
    }
    const format = resolveAudioFormat(params.contentType, params.originalName);
    if (!format) {
      return {
        ok: false,
        error: 'Định dạng không được hỗ trợ. Vui lòng dùng MP3, WAV, OGG, M4A, AAC, FLAC hoặc WebM.',
      };
    }
    if (!hasValidAudioSignature(params.buffer)) {
      return { ok: false, error: 'Nội dung tệp không phải định dạng âm thanh hợp lệ.' };
    }

    const id = crypto.randomUUID();
    const fileName = `${id}${format.ext}`;
    const targetPath = resolveSafeUploadPath(this.uploadsDir, fileName);
    if (!targetPath) {
      return { ok: false, error: 'Đường dẫn lưu trữ không hợp lệ.' };
    }

    fs.writeFileSync(targetPath, params.buffer);

    const track: MusicTrackMeta = {
      id,
      title: sanitizeTrackTitle(params.title || '', params.originalName || fileName),
      fileName,
      mimeType: format.mime,
      sizeBytes: params.buffer.length,
      uploadedAt: new Date().toISOString(),
      source: 'file',
    };

    this.state.tracks.unshift(track);
    if (params.activateNow !== false) {
      this.state.mode = 'custom';
      this.state.activeTrackId = track.id;
    }
    this.saveState();
    return { ok: true, track, state: this.getState() };
  }

  /**
   * Stores one chunk of a large audio file (up to 60MB total, <=3MB per chunk).
   */
  public saveUploadChunk(params: {
    uploadId: string;
    chunkIndex: number;
    buffer: Buffer;
  }): { ok: true } | { ok: false; error: string } {
    if (!isSafeUploadId(params.uploadId)) {
      return { ok: false, error: 'Mã phiên tải lên không hợp lệ.' };
    }
    if (!Number.isInteger(params.chunkIndex) || params.chunkIndex < 0 || params.chunkIndex > 200) {
      return { ok: false, error: 'Chỉ số phần tải lên không hợp lệ.' };
    }
    if (!params.buffer || params.buffer.length === 0) {
      return { ok: false, error: 'Phần dữ liệu tải lên bị trống.' };
    }
    if (params.buffer.length > MAX_CHUNK_BYTES) {
      return { ok: false, error: 'Mỗi phần tải lên vượt quá giới hạn 3MB.' };
    }

    const chunkFile = `${params.uploadId}-${String(params.chunkIndex).padStart(4, '0')}.part`;
    const chunkPath = resolveSafeUploadPath(this.chunksDir, chunkFile);
    if (!chunkPath) {
      return { ok: false, error: 'Đường dẫn lưu phần tạm không hợp lệ.' };
    }

    fs.writeFileSync(chunkPath, params.buffer);
    return { ok: true };
  }

  /**
   * Reassembles all uploaded chunks, verifies audio magic bytes & size limit, and activates the track.
   */
  public finalizeChunkedUpload(params: {
    uploadId: string;
    totalChunks: number;
    contentType?: string;
    originalName?: string;
    title?: string;
    activateNow?: boolean;
  }): { ok: true; track: MusicTrackMeta; state: SystemMusicState } | { ok: false; error: string } {
    if (!isSafeUploadId(params.uploadId)) {
      return { ok: false, error: 'Mã phiên tải lên không hợp lệ.' };
    }
    if (!Number.isInteger(params.totalChunks) || params.totalChunks < 1 || params.totalChunks > 200) {
      return { ok: false, error: 'Số phần tải lên không hợp lệ.' };
    }

    const format = resolveAudioFormat(params.contentType, params.originalName);
    if (!format) {
      return {
        ok: false,
        error: 'Định dạng không được hỗ trợ. Vui lòng dùng MP3, WAV, OGG, M4A, AAC, FLAC hoặc WebM.',
      };
    }

    const chunkPaths: string[] = [];
    let totalSize = 0;

    const cleanupChunks = () => {
      for (const p of chunkPaths) {
        try {
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // Ignore cleanup errors
        }
      }
    };

    for (let i = 0; i < params.totalChunks; i++) {
      const chunkFile = `${params.uploadId}-${String(i).padStart(4, '0')}.part`;
      const chunkPath = resolveSafeUploadPath(this.chunksDir, chunkFile);
      if (!chunkPath || !fs.existsSync(chunkPath)) {
        cleanupChunks();
        return { ok: false, error: `Thiếu phần dữ liệu số ${i + 1}. Vui lòng tải lại tệp.` };
      }
      const st = fs.statSync(chunkPath);
      totalSize += st.size;
      chunkPaths.push(chunkPath);
      if (totalSize > MAX_AUDIO_BYTES) {
        cleanupChunks();
        return { ok: false, error: 'Tệp nhạc vượt quá giới hạn 60MB.' };
      }
    }

    if (totalSize === 0) {
      cleanupChunks();
      return { ok: false, error: 'Tệp nhạc trống.' };
    }

    // Verify magic bytes from the first chunk
    const firstChunkHead = Buffer.alloc(16);
    const fd = fs.openSync(chunkPaths[0], 'r');
    try {
      fs.readSync(fd, firstChunkHead, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }

    if (!hasValidAudioSignature(firstChunkHead)) {
      cleanupChunks();
      return { ok: false, error: 'Nội dung tệp không phải định dạng âm thanh hợp lệ.' };
    }

    const id = crypto.randomUUID();
    const fileName = `${id}${format.ext}`;
    const targetPath = resolveSafeUploadPath(this.uploadsDir, fileName);
    if (!targetPath) {
      cleanupChunks();
      return { ok: false, error: 'Đường dẫn lưu trữ không hợp lệ.' };
    }

    const outFd = fs.openSync(targetPath, 'w');
    try {
      for (const p of chunkPaths) {
        const data = fs.readFileSync(p);
        fs.writeSync(outFd, data);
      }
    } finally {
      fs.closeSync(outFd);
      cleanupChunks();
    }

    const track: MusicTrackMeta = {
      id,
      title: sanitizeTrackTitle(params.title || '', params.originalName || fileName),
      fileName,
      mimeType: format.mime,
      sizeBytes: totalSize,
      uploadedAt: new Date().toISOString(),
      source: 'file',
    };

    this.state.tracks.unshift(track);
    if (params.activateNow !== false) {
      this.state.mode = 'custom';
      this.state.activeTrackId = track.id;
    }
    this.saveState();
    return { ok: true, track, state: this.getState() };
  }

  /**
   * Registers a direct external HTTPS audio URL (ideal for Vercel serverless & large mixes).
   */
  public saveExternalUrlTrack(params: {
    url: string;
    title?: string;
    activateNow?: boolean;
    sizeBytes?: number;
    mimeType?: string;
    provider?: 'kappa' | 'tmpfiles' | 'url';
  }): { ok: true; track: MusicTrackMeta; state: SystemMusicState } | { ok: false; error: string } {
    const safeUrl = validateExternalAudioUrl(params.url);
    if (!safeUrl) {
      return {
        ok: false,
        error: 'Đường dẫn nhạc không hợp lệ. Vui lòng nhập URL công khai bắt đầu bằng https://.',
      };
    }

    let fallbackName = 'Nhạc trực tuyến';
    try {
      const parsed = new URL(safeUrl);
      const base = path.basename(parsed.pathname);
      if (base && base !== '/') fallbackName = decodeURIComponent(base);
    } catch {
      // Keep default fallback
    }

    const safeSize =
      typeof params.sizeBytes === 'number' &&
      Number.isFinite(params.sizeBytes) &&
      params.sizeBytes > 0 &&
      params.sizeBytes <= MAX_AUDIO_BYTES
        ? Math.round(params.sizeBytes)
        : 0;
    const resolvedFormat = resolveAudioFormat(params.mimeType, fallbackName);
    const safeProvider: 'kappa' | 'tmpfiles' | 'url' =
      params.provider === 'kappa' || params.provider === 'tmpfiles' ? params.provider : 'url';

    const id = crypto.randomUUID();
    const track: MusicTrackMeta = {
      id,
      title: sanitizeTrackTitle(params.title || '', fallbackName),
      fileName: '',
      mimeType: resolvedFormat?.mime || 'audio/url',
      sizeBytes: safeSize,
      uploadedAt: new Date().toISOString(),
      source: 'url',
      externalUrl: safeUrl,
      provider: safeProvider,
    };

    this.state.tracks.unshift(track);
    if (params.activateNow !== false) {
      this.state.mode = 'custom';
      this.state.activeTrackId = track.id;
    }
    this.saveState();
    return { ok: true, track, state: this.getState() };
  }

  public updateConfig(patch: {
    mode?: 'synth' | 'custom';
    activeTrackId?: string | null;
    volume?: number;
    loop?: boolean;
  }): { ok: true; state: SystemMusicState } | { ok: false; error: string } {
    if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
      this.state.volume = Math.max(0, Math.min(1, patch.volume));
    }
    if (typeof patch.loop === 'boolean') {
      this.state.loop = patch.loop;
    }
    if (patch.mode === 'synth') {
      this.state.mode = 'synth';
    } else if (patch.mode === 'custom') {
      const targetId = patch.activeTrackId ?? this.state.activeTrackId;
      if (!targetId || !this.state.tracks.some((t) => t.id === targetId)) {
        return { ok: false, error: 'Không tìm thấy bài nhạc đã chọn.' };
      }
      this.state.mode = 'custom';
      this.state.activeTrackId = targetId;
    } else if (patch.activeTrackId !== undefined) {
      if (patch.activeTrackId === null) {
        this.state.mode = 'synth';
        this.state.activeTrackId = null;
      } else if (this.state.tracks.some((t) => t.id === patch.activeTrackId)) {
        this.state.mode = 'custom';
        this.state.activeTrackId = patch.activeTrackId;
      } else {
        return { ok: false, error: 'Không tìm thấy bài nhạc đã chọn.' };
      }
    }

    this.saveState();
    return { ok: true, state: this.getState() };
  }

  public deleteTrack(id: string): { ok: true; state: SystemMusicState } | { ok: false; error: string } {
    const idx = this.state.tracks.findIndex((t) => t.id === id);
    if (idx === -1) {
      return { ok: false, error: 'Không tìm thấy bài nhạc cần xóa.' };
    }
    const [removed] = this.state.tracks.splice(idx, 1);
    if (removed.source !== 'url' && removed.fileName) {
      const filePath = resolveSafeUploadPath(this.uploadsDir, removed.fileName);
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    if (this.state.activeTrackId === id) {
      const fallback = this.state.tracks[0];
      if (fallback) {
        this.state.activeTrackId = fallback.id;
      } else {
        this.state.activeTrackId = null;
        this.state.mode = 'synth';
      }
    }
    this.saveState();
    return { ok: true, state: this.getState() };
  }

  public getTrackFile(id: string): { track: MusicTrackMeta; filePath: string } | null {
    const track = this.state.tracks.find((t) => t.id === id);
    if (!track || track.source === 'url' || !track.fileName) return null;
    const filePath = resolveSafeUploadPath(this.uploadsDir, track.fileName);
    if (!filePath || !fs.existsSync(filePath)) return null;
    return { track, filePath };
  }
}
