import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TREE_CONFIG,
  SNOW_BOUNDS,
  createSeededRandom,
  treeRadiusAt,
  generateTreeParticles,
  generateOrnaments,
  generatePhotoFrames,
  generateGiftBoxes,
  generateSnowData,
  stepSnowPositions,
} from './treeMath';

test('seeded PRNG produces deterministic normalized values in [0, 1)', () => {
  const a = createSeededRandom(42);
  const b = createSeededRandom(42);
  for (let i = 0; i < 20; i++) {
    const va = a();
    const vb = b();
    assert.equal(va, vb);
    assert.ok(va >= 0 && va < 1);
  }
});

test('treeRadiusAt tapers cleanly from base to apex', () => {
  const baseR = treeRadiusAt(0);
  const midR = treeRadiusAt(0.5);
  const topR = treeRadiusAt(1);
  assert.ok(baseR > midR, 'base radius should exceed mid radius');
  assert.ok(midR > topR, 'mid radius should exceed apex radius');
  assert.ok(topR >= 0.05 && topR < 0.3, 'apex should taper tightly');
});

test('generateTreeParticles outputs finite coordinates inside tree cone bounds', () => {
  const data = generateTreeParticles(500, 123);
  assert.equal(data.treePositions.length, 1500);
  assert.equal(data.scatterPositions.length, 1500);
  assert.equal(data.colors.length, 1500);

  for (let i = 0; i < data.count; i++) {
    const x = data.treePositions[i * 3];
    const y = data.treePositions[i * 3 + 1];
    const z = data.treePositions[i * 3 + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    assert.ok(y >= TREE_CONFIG.baseY - 0.01 && y <= TREE_CONFIG.baseY + TREE_CONFIG.height + 0.01);
    const radialDist = Math.hypot(x, z);
    assert.ok(radialDist <= TREE_CONFIG.baseRadius * 1.15);
  }
});

test('generateOrnaments places baubles along the cone exterior with apex tapering', () => {
  const ornaments = generateOrnaments(40);
  assert.equal(ornaments.length, 40);
  for (const orb of ornaments) {
    assert.ok(orb.radius > 0.07 && orb.radius < 0.35);
    assert.ok(orb.position.y > TREE_CONFIG.baseY && orb.position.y < TREE_CONFIG.starY);
  }
  const avgLower = ornaments.slice(0, 8).reduce((s, o) => s + o.radius, 0) / 8;
  const avgUpper = ornaments.slice(-8).reduce((s, o) => s + o.radius, 0) / 8;
  assert.ok(avgLower > avgUpper, 'lower ornaments should average larger than apex ornaments');
});

test('generatePhotoFrames creates 8 distinct frames around the tree perimeter', () => {
  const frames = generatePhotoFrames(8);
  assert.equal(frames.length, 8);
  const ids = new Set(frames.map((f) => f.id));
  assert.equal(ids.size, 8);
  for (const frame of frames) {
    const radial = Math.hypot(frame.position.x, frame.position.z);
    assert.ok(radial > 1.2, 'photo frames should sit outside the tree interior');
  }
});

test('generateGiftBoxes grounds every box at y = 0 with positive dimensions and letter content', () => {
  const boxes = generateGiftBoxes(36);
  assert.ok(boxes.length >= 28, 'should place a lush cluster of gift boxes');
  for (const box of boxes) {
    assert.equal(box.position.y, 0);
    assert.ok(box.width > 0.4 && box.height > 0.4 && box.depth > 0.4);
    const radial = Math.hypot(box.position.x, box.position.z);
    assert.ok(radial >= 1.3 && radial <= 6.0);
    assert.ok(box.letter.heading.length > 0);
    assert.ok(box.letter.lines.length >= 3);
    assert.ok(box.letter.signature.length > 0);
  }
});

test('stepSnowPositions moves snowflakes downward and wraps below minY', () => {
  const snow = generateSnowData(50, 77);
  // Force particle 0 right near the bottom boundary
  snow.positions[1] = SNOW_BOUNDS.minY + 0.05;
  snow.speeds[0] = 2.0;

  stepSnowPositions(snow.positions, snow.speeds, snow.drifts, 0.2, 1.0);
  assert.ok(
    snow.positions[1] > SNOW_BOUNDS.maxY - 2,
    'snowflake falling below minY should wrap back to top',
  );
});
