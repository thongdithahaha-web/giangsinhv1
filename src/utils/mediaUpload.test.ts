import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAudioExtension,
  formatCloudProviderLabel,
  isSafePublicHttpUrl,
  normalizeAudioUrl,
  parseKappaUploadResponse,
  parseTmpfilesUploadResponse,
} from './mediaUpload';

test('normalizeAudioUrl converts tmpfiles.org share links to /dl/ direct HTTPS links', () => {
  assert.equal(
    normalizeAudioUrl('http://tmpfiles.org/123456/noel.mp3'),
    'https://tmpfiles.org/dl/123456/noel.mp3',
  );
  assert.equal(
    normalizeAudioUrl('https://tmpfiles.org/dl/123456/noel.mp3'),
    'https://tmpfiles.org/dl/123456/noel.mp3',
  );
});

test('normalizeAudioUrl converts Dropbox share links and strips relative prefixes', () => {
  assert.equal(
    normalizeAudioUrl('https://www.dropbox.com/s/abc123/song.mp3?dl=0'),
    'https://www.dropbox.com/s/abc123/song.mp3?raw=1',
  );
  assert.equal(
    normalizeAudioUrl('../https://kappa.lol/abc123.m4a'),
    'https://kappa.lol/abc123.m4a',
  );
});

test('isSafePublicHttpUrl and normalizeAudioUrl reject unsafe schemes and private hosts', () => {
  assert.equal(isSafePublicHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafePublicHttpUrl('data:audio/mp3;base64,AAAA'), false);
  assert.equal(isSafePublicHttpUrl('http://localhost:3000/a.mp3'), false);
  assert.equal(isSafePublicHttpUrl('http://127.0.0.1/a.mp3'), false);
  assert.equal(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePublicHttpUrl('https://user:pass@example.com/a.mp3'), false);
  assert.equal(normalizeAudioUrl('javascript:alert(1)'), '');
});

test('parseKappaUploadResponse appends safe extension when missing and upgrades to https', () => {
  assert.equal(
    parseKappaUploadResponse({ link: 'http://kappa.lol/xYz99', ext: '.m4a' }, '.mp3'),
    'https://kappa.lol/xYz99.m4a',
  );
  assert.equal(
    parseKappaUploadResponse({ link: 'https://kappa.lol/xYz99.mp3', ext: '.mp3' }, '.mp3'),
    'https://kappa.lol/xYz99.mp3',
  );
  assert.equal(parseKappaUploadResponse({ link: 'javascript:evil()' }, '.mp3'), null);
});

test('parseTmpfilesUploadResponse extracts direct /dl/ HTTPS URL', () => {
  assert.equal(
    parseTmpfilesUploadResponse({
      status: 'success',
      data: { url: 'http://tmpfiles.org/998877/jingle.m4a' },
    }),
    'https://tmpfiles.org/dl/998877/jingle.m4a',
  );
  assert.equal(parseTmpfilesUploadResponse({ status: 'error' }), null);
});

test('extractAudioExtension and formatCloudProviderLabel return expected values', () => {
  assert.equal(extractAudioExtension('Merry_Christmas_Remix.M4A'), '.m4a');
  assert.equal(extractAudioExtension('no-extension'), '.mp3');
  assert.equal(formatCloudProviderLabel('kappa'), 'Đám mây Kappa');
  assert.equal(formatCloudProviderLabel('tmpfiles'), 'Đám mây Tmpfiles');
  assert.equal(formatCloudProviderLabel('url'), 'Link trực tuyến (URL)');
});
