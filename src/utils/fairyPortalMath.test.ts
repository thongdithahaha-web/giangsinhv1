import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PORTAL_TIMELINE_MS,
  evalCubicBezier,
  evaluatePortalFrame,
  getPortalPhaseAt,
} from './fairyPortalMath';

test('getPortalPhaseAt transitions sequentially through all 5 fairy-tale acts', () => {
  assert.equal(getPortalPhaseAt(-1), 'idle');
  assert.equal(getPortalPhaseAt(0), 'fairy-conjure');
  assert.equal(getPortalPhaseAt(PORTAL_TIMELINE_MS.FAIRY_CONJURE_END), 'key-unlock');
  assert.equal(getPortalPhaseAt(PORTAL_TIMELINE_MS.KEY_UNLOCK_END), 'door-open');
  assert.equal(getPortalPhaseAt(PORTAL_TIMELINE_MS.DOOR_OPEN_END), 'star-ascend');
  assert.equal(getPortalPhaseAt(PORTAL_TIMELINE_MS.STAR_ASCEND_END), 'apex-ignite');
  assert.equal(getPortalPhaseAt(PORTAL_TIMELINE_MS.TOTAL_END), 'done');
});

test('evalCubicBezier hits exact endpoints at t=0 and t=1', () => {
  const p0 = { x: 100, y: 200 };
  const p3 = { x: 720, y: 120 };
  const start = evalCubicBezier(p0, { x: 300, y: 50 }, { x: 500, y: 300 }, p3, 0);
  const end = evalCubicBezier(p0, { x: 300, y: 50 }, { x: 500, y: 300 }, p3, 1);
  assert.deepEqual(start, p0);
  assert.deepEqual(end, p3);
});

test('evaluatePortalFrame conjures golden key with fairy wand, unlocks keyhole, opens doors, and ignites apex star', () => {
  const viewport = { width: 1440, height: 900 };
  const apex = { x: 720, y: 92 };

  const idle = evaluatePortalFrame(-1, viewport, apex);
  assert.equal(idle.doorOpenAngleDeg, 0);
  assert.equal(idle.fairyOpacity, 0);
  assert.equal(idle.keyOpacity, 0);
  assert.equal(idle.shouldIgnite3DStar, false);

  const conjureLate = evaluatePortalFrame(PORTAL_TIMELINE_MS.FAIRY_CONJURE_END - 120, viewport, apex);
  assert.equal(conjureLate.phase, 'fairy-conjure');
  assert.ok(conjureLate.fairyOpacity > 0.9);
  assert.ok(conjureLate.keyOpacity > 0.8);
  assert.equal(conjureLate.doorOpenAngleDeg, 0);

  const keyTurning = evaluatePortalFrame(
    PORTAL_TIMELINE_MS.FAIRY_CONJURE_END + 780,
    viewport,
    apex,
  );
  assert.equal(keyTurning.phase, 'key-unlock');
  assert.equal(keyTurning.keyInserted, true);
  assert.ok(keyTurning.keyRotationDeg > 40);
  assert.ok(Math.abs(keyTurning.keyPos.x - viewport.width * 0.5) < 2);

  const midDoor = evaluatePortalFrame(
    (PORTAL_TIMELINE_MS.KEY_UNLOCK_END + PORTAL_TIMELINE_MS.DOOR_OPEN_END) / 2,
    viewport,
    apex,
  );
  assert.equal(midDoor.phase, 'door-open');
  assert.ok(midDoor.doorOpenAngleDeg > 35 && midDoor.doorOpenAngleDeg < 80);
  assert.ok(midDoor.slitGlowIntensity > 1.0);

  const ignite = evaluatePortalFrame(PORTAL_TIMELINE_MS.STAR_ASCEND_END + 100, viewport, apex);
  assert.equal(ignite.phase, 'apex-ignite');
  assert.equal(ignite.shouldIgnite3DStar, true);
  assert.deepEqual(ignite.starPos, apex);
  assert.equal(ignite.portalOpacity, 0);
});
