import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MusicStore,
  hasValidAudioSignature,
  resolveSafeUploadPath,
  sanitizeTrackTitle,
  validateExternalAudioUrl,
} from './musicStore';
import { AdminAuthStore } from './authStore';

function createTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeFakeWavBuffer(extraBytes = 0): Buffer {
  const buf = Buffer.alloc(44 + extraBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + extraBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  return buf;
}

function makeFakeM4aBuffer(size = 128): Buffer {
  const buf = Buffer.alloc(size);
  buf.writeUInt32BE(24, 0);
  buf.write('ftyp', 4);
  buf.write('M4A ', 8);
  return buf;
}

test('hasValidAudioSignature accepts WAV, M4A ftyp, and MP3 ID3 and rejects HTML/script payloads', () => {
  assert.equal(hasValidAudioSignature(makeFakeWavBuffer()), true);
  assert.equal(hasValidAudioSignature(makeFakeM4aBuffer()), true);
  assert.equal(hasValidAudioSignature(Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00])), true);
  assert.equal(hasValidAudioSignature(Buffer.from('<html><script>alert(1)</script></html>')), false);
});

test('resolveSafeUploadPath blocks directory traversal attempts', () => {
  const base = '/tmp/music-uploads';
  assert.equal(resolveSafeUploadPath(base, '../secret.json'), null);
  assert.equal(resolveSafeUploadPath(base, 'a/b.mp3'), null);
  assert.ok(resolveSafeUploadPath(base, 'track-123.mp3')?.startsWith(base + path.sep));
});

test('sanitizeTrackTitle trims unsafe control chars and limits length', () => {
  assert.equal(sanitizeTrackTitle('  Jingle\nBells <3>  ', 'fallback.mp3'), 'Jingle Bells 3');
  assert.equal(sanitizeTrackTitle('', 'Silent Night.mp3'), 'Silent Night');
});

test('validateExternalAudioUrl normalizes tmpfiles/Dropbox and rejects private/localhost/javascript URLs', () => {
  assert.equal(
    validateExternalAudioUrl('https://cdn.example.com/audio/noel-remix.m4a'),
    'https://cdn.example.com/audio/noel-remix.m4a',
  );
  assert.equal(
    validateExternalAudioUrl('http://tmpfiles.org/12345/noel.mp3'),
    'https://tmpfiles.org/dl/12345/noel.mp3',
  );
  assert.equal(
    validateExternalAudioUrl('https://www.dropbox.com/s/id123/xmas.mp3?dl=0'),
    'https://www.dropbox.com/s/id123/xmas.mp3?raw=1',
  );
  assert.equal(validateExternalAudioUrl('http://localhost:3000/secret.mp3'), null);
  assert.equal(validateExternalAudioUrl('http://127.0.0.1/test.mp3'), null);
  assert.equal(validateExternalAudioUrl('http://192.168.1.5/test.mp3'), null);
  assert.equal(validateExternalAudioUrl('javascript:alert(1)'), null);
});

test('MusicStore supports chunked M4A upload assembly, cloud/external URLs, config updates, and cleanup', () => {
  const dir = createTempDir('xmas-music-');
  try {
    const store = new MusicStore(dir);
    assert.equal(store.getState().mode, 'synth');

    // Simulate a multi-chunk M4A upload
    const fullM4a = makeFakeM4aBuffer(500);
    const c0 = store.saveUploadChunk({
      uploadId: 'up_test_chunk_01',
      chunkIndex: 0,
      buffer: fullM4a.subarray(0, 250),
    });
    const c1 = store.saveUploadChunk({
      uploadId: 'up_test_chunk_01',
      chunkIndex: 1,
      buffer: fullM4a.subarray(250),
    });
    assert.equal(c0.ok, true);
    assert.equal(c1.ok, true);

    const finalized = store.finalizeChunkedUpload({
      uploadId: 'up_test_chunk_01',
      totalChunks: 2,
      contentType: 'audio/x-m4a',
      originalName: 'Top-20-Nhac-Noel.m4a',
      title: 'Nhạc Noel Remix',
      activateNow: true,
    });
    assert.equal(finalized.ok, true);
    if (finalized.ok) {
      assert.equal(finalized.state.mode, 'custom');
      assert.equal(finalized.state.activeTrackId, finalized.track.id);
      assert.equal(finalized.track.sizeBytes, 500);
      const fileInfo = store.getTrackFile(finalized.track.id);
      assert.ok(fileInfo && fs.existsSync(fileInfo.filePath));
      assert.equal(fs.statSync(fileInfo.filePath).size, 500);
    }

    // Add a cloud-uploaded HTTPS URL track with provider + size metadata
    const urlRes = store.saveExternalUrlTrack({
      url: 'http://tmpfiles.org/556677/merry-christmas.m4a',
      title: 'Merry Christmas Cloud',
      activateNow: true,
      sizeBytes: 39390000,
      mimeType: 'audio/x-m4a',
      provider: 'tmpfiles',
    });
    assert.equal(urlRes.ok, true);
    if (urlRes.ok) {
      assert.equal(urlRes.track.source, 'url');
      assert.equal(urlRes.track.externalUrl, 'https://tmpfiles.org/dl/556677/merry-christmas.m4a');
      assert.equal(urlRes.track.provider, 'tmpfiles');
      assert.equal(urlRes.track.sizeBytes, 39390000);
      assert.equal(urlRes.track.mimeType, 'audio/mp4');
      assert.equal(urlRes.state.activeTrackId, urlRes.track.id);
      const del = store.deleteTrack(urlRes.track.id);
      assert.equal(del.ok, true);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AdminAuthStore issues stateless HMAC Bearer tokens verified across separate serverless instances', async () => {
  const dir = createTempDir('xmas-auth-');
  try {
    // Instance A (e.g., Vercel lambda 1)
    const authA = new AdminAuthStore(dir, {
      username: 'lekimlam',
      password: 'EnvSecretPassword#1',
    });
    assert.equal(authA.isSetupRequired(), false);

    const login = await authA.verifyLogin('lekimlam', 'EnvSecretPassword#1');
    assert.equal(login.ok, true);

    // Instance B (separate cold instance with same env password) verifies token without shared RAM
    const authB = new AdminAuthStore(dir, {
      username: 'lekimlam',
      password: 'EnvSecretPassword#1',
    });
    if (login.ok) {
      const session = authB.verifyBearerHeader(`Bearer ${login.token}`);
      assert.equal(session?.username, 'lekimlam');
    }

    // First-run claim flow when env password is empty
    const claimDir = createTempDir('xmas-claim-');
    try {
      const claimStore = new AdminAuthStore(claimDir, { username: 'lekimlam', password: '' });
      assert.equal(claimStore.isSetupRequired(), true);
      const claim = await claimStore.claimInitialAdmin('lekimlam', 'FirstRun#2025');
      assert.equal(claim.ok, true);
      assert.equal(claimStore.isSetupRequired(), false);
      const secondClaim = await claimStore.claimInitialAdmin('attacker', 'Other#2025');
      assert.equal(secondClaim.ok, false);
    } finally {
      fs.rmSync(claimDir, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
