/**
 * Client-side direct cloud upload (CORS), smart URL normalization, and image compression
 * adapted from trianthayco2.html (/assets/upload-audio.js).
 *
 * Bypasses Vercel's 4.5MB serverless request body limit and ephemeral /tmp disk by
 * uploading directly from the browser to public CORS cloud hosts (Kappa.lol -> Tmpfiles.org),
 * while safely validating returned HTTPS URLs and falling back to server chunked upload.
 */

export type CloudUploadProvider = 'kappa' | 'tmpfiles';

export interface CloudUploadProgress {
  provider: CloudUploadProvider;
  percent: number;
}

export interface CloudUploadResult {
  ok: true;
  url: string;
  provider: CloudUploadProvider;
}

export interface CloudUploadFailure {
  ok: false;
  error: string;
}

const ALLOWED_AUDIO_EXT_RE = /\.(mp3|m4a|wav|ogg|aac|flac|mp4|webm)$/i;

/**
 * Checks whether a URL is a safe, public HTTP(S) URL (blocks javascript:, data:, localhost, private IPs).
 */
export function isSafePublicHttpUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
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
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalizes direct audio URLs (adapted from normalizeAudioUrl in upload-audio.js):
 * - Strips accidental relative prefixes before https://
 * - Converts tmpfiles.org/<id>/<file> -> https://tmpfiles.org/dl/<id>/<file>
 * - Converts Dropbox share links (?dl=0) -> ?raw=1 for direct HTMLAudioElement streaming
 * - Upgrades http:// on known HTTPS hosts (tmpfiles.org, kappa.lol) to https://
 */
export function normalizeAudioUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let val = rawUrl.trim();
  if (!val) return '';

  // Strip accidental relative prefix before embedded http(s)://
  const embeddedProto = val.match(/^(?:\.\.?\/|\/)+(https?:\/\/.+)$/i);
  if (embeddedProto) {
    val = embeddedProto[1];
  }

  if (!isSafePublicHttpUrl(val)) {
    return '';
  }

  try {
    const parsed = new URL(val);
    const host = parsed.hostname.toLowerCase();

    // tmpfiles.org share links need /dl/ to serve the raw media stream
    if (host === 'tmpfiles.org' || host === 'www.tmpfiles.org') {
      parsed.protocol = 'https:';
      parsed.hostname = 'tmpfiles.org';
      if (!parsed.pathname.startsWith('/dl/')) {
        parsed.pathname = `/dl${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}`;
      }
      return parsed.toString();
    }

    if (host === 'kappa.lol' || host.endsWith('.kappa.lol')) {
      parsed.protocol = 'https:';
      return parsed.toString();
    }

    // Dropbox share links -> direct stream
    if (host === 'www.dropbox.com' || host === 'dropbox.com') {
      parsed.protocol = 'https:';
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
      return parsed.toString();
    }

    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Parses kappa.lol JSON upload response ({ link, ext }) and ensures a safe HTTPS URL.
 */
export function parseKappaUploadResponse(payload: unknown, fallbackExt = ''): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as { link?: unknown; ext?: unknown };
  if (typeof obj.link !== 'string') return null;
  const baseLink = obj.link.trim();
  if (!isSafePublicHttpUrl(baseLink)) return null;

  const rawExt = typeof obj.ext === 'string' && obj.ext.trim() ? obj.ext.trim() : fallbackExt;
  const safeExt = /^\.[a-z0-9]{2,5}$/i.test(rawExt) ? rawExt : '';
  const finalLink =
    safeExt && !baseLink.toLowerCase().endsWith(safeExt.toLowerCase())
      ? `${baseLink}${safeExt}`
      : baseLink;

  return normalizeAudioUrl(finalLink) || null;
}

/**
 * Parses tmpfiles.org JSON upload response ({ status: "success", data: { url } }) -> direct /dl/ HTTPS URL.
 */
export function parseTmpfilesUploadResponse(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as { status?: unknown; data?: { url?: unknown } };
  const rawUrl = obj.data && typeof obj.data.url === 'string' ? obj.data.url : '';
  if (!rawUrl) return null;
  return normalizeAudioUrl(rawUrl) || null;
}

export function extractAudioExtension(fileName: string): string {
  const match = (fileName || '').match(ALLOWED_AUDIO_EXT_RE);
  return match ? `.${match[1].toLowerCase()}` : '.mp3';
}

export function formatCloudProviderLabel(provider?: string): string {
  if (provider === 'kappa') return 'Đám mây Kappa';
  if (provider === 'tmpfiles') return 'Đám mây Tmpfiles';
  return 'Link trực tuyến (URL)';
}

function xhrPostFormData(
  endpoint: string,
  formData: FormData,
  timeoutMs: number,
  onPercent: (pct: number) => void,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') {
      reject(new Error('xhr_unavailable'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.timeout = timeoutMs;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onPercent(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error('invalid_json'));
        }
      } else {
        reject(new Error(`http_${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('network_error'));
    xhr.ontimeout = () => reject(new Error('timeout'));
    xhr.onabort = () => reject(new Error('aborted'));

    xhr.send(formData);
  });
}

/**
 * Uploads an audio file directly from the browser via CORS cloud hosts:
 * 1) kappa.lol (same primary host as trianthayco2.html)
 * 2) tmpfiles.org (automatic fallback with /dl/ direct stream conversion)
 */
export async function uploadAudioDirectToCloud(
  file: File,
  onProgress?: (progress: CloudUploadProgress) => void,
): Promise<CloudUploadResult | CloudUploadFailure> {
  const ext = extractAudioExtension(file.name);
  const safeName = file.name || `audio${ext}`;
  // Scale timeout generously for large 30-60MB audio files
  const timeoutMs = Math.max(25000, Math.min(120000, Math.round(file.size / 1024) * 3));

  // Provider 1: kappa.lol (CORS direct)
  try {
    onProgress?.({ provider: 'kappa', percent: 2 });
    const fd = new FormData();
    fd.append('file', file, safeName);
    const json = await xhrPostFormData('https://kappa.lol/api/upload', fd, Math.min(timeoutMs, 45000), (pct) => {
      onProgress?.({ provider: 'kappa', percent: pct });
    });
    const url = parseKappaUploadResponse(json, ext);
    if (url) {
      onProgress?.({ provider: 'kappa', percent: 100 });
      return { ok: true, url, provider: 'kappa' };
    }
  } catch {
    // Fall through to Provider 2
  }

  // Provider 2: tmpfiles.org (CORS direct -> normalized /dl/ stream URL)
  try {
    onProgress?.({ provider: 'tmpfiles', percent: 2 });
    const fd = new FormData();
    fd.append('file', file, safeName);
    const json = await xhrPostFormData('https://tmpfiles.org/api/v1/upload', fd, timeoutMs, (pct) => {
      onProgress?.({ provider: 'tmpfiles', percent: pct });
    });
    const url = parseTmpfilesUploadResponse(json);
    if (url) {
      onProgress?.({ provider: 'tmpfiles', percent: 100 });
      return { ok: true, url, provider: 'tmpfiles' };
    }
  } catch {
    // Fall through to caller fallback (server chunked upload)
  }

  return {
    ok: false,
    error: 'Không thể tải trực tiếp lên đám mây, sẽ tự động chuyển sang máy chủ hệ thống.',
  };
}

/**
 * Compresses an uploaded photo on the client canvas before storing in IndexedDB / rendering on the 3D tree
 * (adapted from compressImageToJpeg in upload-audio.js).
 */
export function compressImageFile(
  file: File,
  maxDimension = 900,
  quality = 0.82,
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDimension || h > maxDimension) {
          if (w > h) {
            h = Math.round((h * maxDimension) / w);
            w = maxDimension;
          } else {
            w = Math.round((w * maxDimension) / h);
            h = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không thể nén ảnh trên trình duyệt.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ blob, dataUrl });
            } else {
              reject(new Error('Không thể chuyển ảnh sang định dạng JPEG.'));
            }
          },
          'image/jpeg',
          quality,
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
