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
} from './musicStore';
import { AdminAuthStore } from './authStore';

function createTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeFakeWavBuffer(): Buffer {
  // Minimal valid RIFF/WAVE header (44 bytes)
  const buf = Buffer.alloc(44);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  return buf;
}

test('hasValidAudioSignature accepts WAV and MP3 ID3 and rejects HTML/script payloads', () => {
  assert.equal(hasValidAudioSignature(makeFakeWavBuffer()), true);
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

test('MusicStore saves valid audio, activates immediately, updates config, and deletes cleanly', () => {
  const dir = createTempDir('xmas-music-');
  try {
    const store = new MusicStore(dir);
    assert.equal(store.getState().mode, 'synth');

    const upload = store.saveUploadedTrack({
      buffer: makeFakeWavBuffer(),
      contentType: 'audio/wav',
      originalName: 'jingle.wav',
      title: 'Nhạc Noel Mới',
      activateNow: true,
    });
    assert.equal(upload.ok, true);
    if (upload.ok) {
      assert.equal(upload.state.mode, 'custom');
      assert.equal(upload.state.activeTrackId, upload.track.id);
      assert.equal(upload.state.tracks.length, 1);

      const fileInfo = store.getTrackFile(upload.track.id);
      assert.ok(fileInfo && fs.existsSync(fileInfo.filePath));

      const switchBack = store.updateConfig({ mode: 'synth', volume: 0.6 });
      assert.equal(switchBack.ok, true);
      if (switchBack.ok) {
        assert.equal(switchBack.state.mode, 'synth');
        assert.equal(switchBack.state.volume, 0.6);
      }

      const deleted = store.deleteTrack(upload.track.id);
      assert.equal(deleted.ok, true);
      if (deleted.ok) {
        assert.equal(deleted.state.tracks.length, 0);
        assert.equal(deleted.state.activeTrackId, null);
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AdminAuthStore enforces one-time scrypt claim, login verification, and Bearer session lifecycle', async () => {
  const dir = createTempDir('xmas-auth-');
  try {
    const auth = new AdminAuthStore(dir, { username: 'lekimlam', password: '' });
    assert.equal(auth.isSetupRequired(), true);

    const claim = await auth.claimInitialAdmin('lekimlam', 'TestPass#99');
    assert.equal(claim.ok, true);
    assert.equal(auth.isSetupRequired(), false);

    // Second claim must be rejected
    const secondClaim = await auth.claimInitialAdmin('attacker', 'OtherPass#1');
    assert.equal(secondClaim.ok, false);

    // Wrong password rejected
    const badLogin = await auth.verifyLogin('lekimlam', 'wrong-pass');
    assert.equal(badLogin.ok, false);

    // Right password issues valid Bearer session
    const goodLogin = await auth.verifyLogin('lekimlam', 'TestPass#99');
    assert.equal(goodLogin.ok, true);
    if (goodLogin.ok) {
      const session = auth.verifyBearerHeader(`Bearer ${goodLogin.token}`);
      assert.equal(session?.username, 'lekimlam');

      auth.revokeBearerHeader(`Bearer ${goodLogin.token}`);
      assert.equal(auth.verifyBearerHeader(`Bearer ${goodLogin.token}`), null);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
