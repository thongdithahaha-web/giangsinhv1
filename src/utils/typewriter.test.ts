import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTypewriterState, getCharDelayMs } from './typewriter';

test('computeTypewriterState starts empty at 0 visible chars', () => {
  const state = computeTypewriterState(['Giáng Sinh an lành!', 'Chúc mừng năm mới!'], '♥ Bạn ♥', 0);
  assert.deepEqual(state.visibleLines, ['', '']);
  assert.equal(state.visibleSignature, '');
  assert.equal(state.activeLineIndex, 0);
  assert.equal(state.typingSignature, false);
  assert.equal(state.isComplete, false);
  assert.ok(state.totalChars > 0);
});

test('computeTypewriterState reveals partial Vietnamese lines accurately', () => {
  const lines = ['Chúc mừng Giáng Sinh', 'An lành ấm áp'];
  const state = computeTypewriterState(lines, '♥ Friend ♥', 9);
  assert.equal(state.visibleLines[0], 'Chúc mừng');
  assert.equal(state.visibleLines[1], '');
  assert.equal(state.activeLineIndex, 0);
  assert.equal(state.isComplete, false);
});

test('computeTypewriterState transitions into signature after body lines complete', () => {
  const lines = ['Hi', 'Noel'];
  const state = computeTypewriterState(lines, '♥ You ♥', 8);
  assert.deepEqual(state.visibleLines, ['Hi', 'Noel']);
  assert.equal(state.visibleSignature, '♥ ');
  assert.equal(state.typingSignature, true);
  assert.equal(state.isComplete, false);
});

test('computeTypewriterState marks complete when count reaches totalChars', () => {
  const lines = ['Merry Christmas'];
  const sig = '♥ Friend ♥';
  const state = computeTypewriterState(lines, sig, 999);
  assert.deepEqual(state.visibleLines, lines);
  assert.equal(state.visibleSignature, sig);
  assert.equal(state.isComplete, true);
  assert.equal(state.activeLineIndex, null);
  assert.equal(state.typingSignature, false);
});

test('getCharDelayMs pauses longer on punctuation than regular letters', () => {
  assert.ok(getCharDelayMs('.') > getCharDelayMs(','));
  assert.ok(getCharDelayMs(',') > getCharDelayMs('a'));
});
