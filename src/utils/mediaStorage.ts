/**
 * Lightweight IndexedDB cache for uploaded audio & photo blobs
 * (inspired by lkimlam_audio_db in trianthayco2.html / upload-audio.js).
 * Enables instant zero-latency local playback and cross-reload photo persistence.
 */

const DB_NAME = 'christmas_tree_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_blobs';

export interface CachedMediaRecord {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  updatedAt: number;
}

function openMediaDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaBlob(id: string, blob: Blob, filename?: string): Promise<boolean> {
  if (!id || !blob) return false;
  try {
    const db = await openMediaDB();
    if (!db) return false;
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: CachedMediaRecord = {
        id,
        blob,
        name: filename || 'media',
        type: blob.type || 'application/octet-stream',
        size: blob.size,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  if (!id) return null;
  try {
    const db = await openMediaDB();
    if (!db) return null;
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as CachedMediaRecord | undefined;
        resolve(rec?.blob instanceof Blob ? rec.blob : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(id: string): Promise<boolean> {
  if (!id) return false;
  try {
    const db = await openMediaDB();
    if (!db) return false;
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getMediaRecordsByPrefix(prefix: string): Promise<CachedMediaRecord[]> {
  if (!prefix) return [];
  try {
    const db = await openMediaDB();
    if (!db) return [];
    return await new Promise<CachedMediaRecord[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = (req.result as CachedMediaRecord[] | undefined) ?? [];
        resolve(
          all.filter(
            (item) => item && typeof item.id === 'string' && item.id.startsWith(prefix) && item.blob instanceof Blob,
          ),
        );
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}
