/**
 * Pure choreography math for the 5-Act Fairy-Tale Storybook Portal intro:
 * 1) fairy-conjure: Luminous fairy glides in with magic wand, waves it to conjure a golden key
 * 2) key-unlock:    Golden key glides into the door's keyhole and turns 90° with a spark burst
 * 3) door-open:     3D arched double doors swing open, blinding golden light slit blooms, star awakens
 * 4) star-ascend:   Star glides up through the pitch-dark interior toward the tree apex
 * 5) apex-ignite:   Star docks on top of the 3D tree, cascading golden light from top to bottom
 */

export interface Point2D {
  x: number;
  y: number;
}

export type PortalPhase =
  | 'idle'
  | 'fairy-conjure'
  | 'key-unlock'
  | 'door-open'
  | 'star-ascend'
  | 'apex-ignite'
  | 'done';

export const PORTAL_TIMELINE_MS = {
  FAIRY_CONJURE_END: 1550,
  KEY_UNLOCK_END: 2650,
  DOOR_OPEN_END: 3850,
  STAR_ASCEND_END: 5100,
  TOTAL_END: 5850,
} as const;

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Evaluates a cubic Bezier curve at parameter t in [0, 1].
 */
export function evalCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number,
): Point2D {
  const u = clamp01(t);
  const inv = 1 - u;
  const inv2 = inv * inv;
  const u2 = u * u;
  return {
    x: inv2 * inv * p0.x + 3 * inv2 * u * p1.x + 3 * inv * u2 * p2.x + u2 * u * p3.x,
    y: inv2 * inv * p0.y + 3 * inv2 * u * p1.y + 3 * inv * u2 * p2.y + u2 * u * p3.y,
  };
}

/**
 * Computes the active portal phase for a given elapsed time in ms.
 */
export function getPortalPhaseAt(elapsedMs: number): PortalPhase {
  if (elapsedMs < 0) return 'idle';
  if (elapsedMs < PORTAL_TIMELINE_MS.FAIRY_CONJURE_END) return 'fairy-conjure';
  if (elapsedMs < PORTAL_TIMELINE_MS.KEY_UNLOCK_END) return 'key-unlock';
  if (elapsedMs < PORTAL_TIMELINE_MS.DOOR_OPEN_END) return 'door-open';
  if (elapsedMs < PORTAL_TIMELINE_MS.STAR_ASCEND_END) return 'star-ascend';
  if (elapsedMs < PORTAL_TIMELINE_MS.TOTAL_END) return 'apex-ignite';
  return 'done';
}

export interface PortalFrameState {
  phase: PortalPhase;
  // Fairy & Magic Wand state
  fairyPos: Point2D;
  fairyScale: number;
  fairyOpacity: number;
  fairyTiltDeg: number;
  fairyWingFlap: number; // 0..1 flutter factor
  wandTipPos: Point2D;
  wandSwingDeg: number;
  // Conjured Golden Key state
  keyPos: Point2D;
  keyScale: number;
  keyOpacity: number;
  keyRotationDeg: number;
  keyTurnProgress: number; // 0..1 turn inside keyhole
  keyInserted: boolean;
  // Emerging Golden Star state
  starPos: Point2D;
  starScale: number;
  starOpacity: number;
  starRotationDeg: number;
  // Storybook Double Door & Light Slit state
  doorOpenAngleDeg: number;
  slitGlowIntensity: number;
  slitWidthRatio: number;
  portalScale: number;
  portalOpacity: number;
  apexBurstProgress: number;
  shouldIgnite3DStar: boolean;
}

/**
 * Deterministic frame solver for the full 5-act fairytale portal entrance.
 */
export function evaluatePortalFrame(
  elapsedMs: number,
  viewport: { width: number; height: number },
  apexTarget: Point2D,
  doorCenterOverride?: Point2D,
): PortalFrameState {
  const { width, height } = viewport;
  const isCompact = width < 640;
  const doorCenter: Point2D = doorCenterOverride ?? { x: width * 0.5, y: height * 0.52 };
  const phase = getPortalPhaseAt(elapsedMs);

  // Fairy glides from upper-left sky to hover gracefully left of the door's keyhole
  const fairyOffsetX = isCompact ? Math.min(106, width * 0.29) : 162;
  const fairyStart: Point2D = { x: width * 0.08, y: height * 0.16 };
  const fairyHover: Point2D = { x: doorCenter.x - fairyOffsetX, y: doorCenter.y - 18 };
  const fairyExit: Point2D = { x: doorCenter.x - fairyOffsetX - 58, y: doorCenter.y - 150 };

  // Magic wand tip relative to fairy center (pointing right toward keyhole)
  const wandOffsetX = isCompact ? 46 : 60;
  const wandOffsetY = isCompact ? -16 : -22;
  const keyConjurePos: Point2D = {
    x: fairyHover.x + wandOffsetX + (isCompact ? 20 : 32),
    y: fairyHover.y + wandOffsetY + 12,
  };

  // Act 4: Star glides through the open glowing portal in a fairy S-curve up to the 3D tree apex
  const p1Out: Point2D = { x: width * 0.64, y: height * 0.46 };
  const p2Out: Point2D = {
    x: width * 0.36,
    y: Math.max(height * 0.18, apexTarget.y + height * 0.14),
  };

  const wingFlap = 0.5 + 0.5 * Math.sin(Math.max(0, elapsedMs) * 0.038);

  if (phase === 'idle') {
    return {
      phase,
      fairyPos: fairyStart,
      fairyScale: 0,
      fairyOpacity: 0,
      fairyTiltDeg: 0,
      fairyWingFlap: 0.5,
      wandTipPos: { x: fairyStart.x + wandOffsetX, y: fairyStart.y + wandOffsetY },
      wandSwingDeg: 0,
      keyPos: keyConjurePos,
      keyScale: 0,
      keyOpacity: 0,
      keyRotationDeg: -18,
      keyTurnProgress: 0,
      keyInserted: false,
      starPos: doorCenter,
      starScale: 0,
      starOpacity: 0,
      starRotationDeg: 0,
      doorOpenAngleDeg: 0,
      slitGlowIntensity: 0.18,
      slitWidthRatio: 0.008,
      portalScale: 1,
      portalOpacity: 1,
      apexBurstProgress: 0,
      shouldIgnite3DStar: false,
    };
  }

  // Act 1: Fairy flies in from upper-left sky and waves magic wand to conjure the golden key
  if (phase === 'fairy-conjure') {
    const rawT = clamp01(elapsedMs / PORTAL_TIMELINE_MS.FAIRY_CONJURE_END);
    const flyT = easeOutCubic(clamp01(rawT / 0.52));
    const conjureT = clamp01((rawT - 0.44) / 0.56);

    const baseFairyPos = evalCubicBezier(
      fairyStart,
      { x: width * 0.2, y: height * 0.12 },
      { x: fairyHover.x - 40, y: fairyHover.y - 68 },
      fairyHover,
      flyT,
    );
    const bobY = Math.sin(rawT * Math.PI * 3) * 6;
    const fairyPos: Point2D = { x: baseFairyPos.x, y: baseFairyPos.y + bobY };

    // Graceful circular wand flourish during key conjuring
    const wandSwingDeg = conjureT > 0 ? Math.sin(conjureT * Math.PI * 2.2) * 26 : -14 * (1 - flyT);
    const wandRad = (wandSwingDeg * Math.PI) / 180;
    const wandTipPos: Point2D = {
      x: fairyPos.x + wandOffsetX + Math.sin(wandRad) * 14,
      y: fairyPos.y + wandOffsetY - Math.cos(wandRad) * 8 + 8,
    };

    const keyAppear = easeOutBack(clamp01((conjureT - 0.12) / 0.72));
    const keyOpacity = clamp01((conjureT - 0.08) / 0.36);

    return {
      phase,
      fairyPos,
      fairyScale: (isCompact ? 0.78 : 1) * (0.68 + 0.32 * flyT),
      fairyOpacity: clamp01(rawT * 5),
      fairyTiltDeg: (1 - flyT) * 14 + Math.sin(rawT * Math.PI * 2) * 3,
      fairyWingFlap: wingFlap,
      wandTipPos,
      wandSwingDeg,
      keyPos: {
        x: keyConjurePos.x,
        y: keyConjurePos.y + Math.sin(conjureT * Math.PI * 2) * 4,
      },
      keyScale: (isCompact ? 0.82 : 1) * Math.max(0, keyAppear),
      keyOpacity,
      keyRotationDeg: -22 + 22 * easeOutCubic(conjureT),
      keyTurnProgress: 0,
      keyInserted: false,
      starPos: doorCenter,
      starScale: 0,
      starOpacity: 0,
      starRotationDeg: 0,
      doorOpenAngleDeg: 0,
      slitGlowIntensity: 0.18 + 0.18 * conjureT,
      slitWidthRatio: 0.008 + 0.008 * conjureT,
      portalScale: 1,
      portalOpacity: 1,
      apexBurstProgress: 0,
      shouldIgnite3DStar: false,
    };
  }

  // Act 2: Golden key floats straight into the keyhole, inserts, and rotates 90° to unlock the doors
  if (phase === 'key-unlock') {
    const rawT = clamp01(
      (elapsedMs - PORTAL_TIMELINE_MS.FAIRY_CONJURE_END) /
        (PORTAL_TIMELINE_MS.KEY_UNLOCK_END - PORTAL_TIMELINE_MS.FAIRY_CONJURE_END),
    );
    const glideT = easeInOutCubic(clamp01(rawT / 0.45));
    const turnT = easeInOutCubic(clamp01((rawT - 0.46) / 0.38));
    const dissolveT = clamp01((rawT - 0.82) / 0.18);

    const fairyPos: Point2D = {
      x: fairyHover.x + Math.sin(rawT * Math.PI) * 6,
      y: fairyHover.y + Math.sin(rawT * Math.PI * 2.5) * 6,
    };
    const wandSwingDeg = 8 + Math.sin(rawT * Math.PI * 2) * 10;
    const wandTipPos: Point2D = {
      x: fairyPos.x + wandOffsetX,
      y: fairyPos.y + wandOffsetY + Math.sin(rawT * Math.PI * 2) * 6,
    };

    const keyPos = evalCubicBezier(
      keyConjurePos,
      { x: (keyConjurePos.x + doorCenter.x) * 0.5, y: keyConjurePos.y - 16 },
      { x: doorCenter.x - 18, y: doorCenter.y - 4 },
      doorCenter,
      glideT,
    );

    return {
      phase,
      fairyPos,
      fairyScale: isCompact ? 0.78 : 1,
      fairyOpacity: 1,
      fairyTiltDeg: 3 * Math.sin(rawT * Math.PI),
      fairyWingFlap: wingFlap,
      wandTipPos,
      wandSwingDeg,
      keyPos,
      keyScale: (isCompact ? 0.82 : 1) * (1 - 0.2 * turnT) * (1 + 0.35 * dissolveT),
      keyOpacity: Math.max(0, 1 - dissolveT),
      keyRotationDeg: turnT * 90,
      keyTurnProgress: turnT,
      keyInserted: rawT >= 0.45,
      starPos: doorCenter,
      starScale: 0.35 * dissolveT,
      starOpacity: dissolveT * 0.85,
      starRotationDeg: dissolveT * 120,
      doorOpenAngleDeg: 0,
      slitGlowIntensity: 0.32 + 0.72 * turnT + 0.25 * dissolveT,
      slitWidthRatio: 0.014 + 0.032 * turnT,
      portalScale: 1,
      portalOpacity: 1,
      apexBurstProgress: 0,
      shouldIgnite3DStar: false,
    };
  }

  // Act 3: Doors swing open in 3D, dazzling vertical light slit blooms, fairy twirls upward & fades, star awakens
  if (phase === 'door-open') {
    const rawT = clamp01(
      (elapsedMs - PORTAL_TIMELINE_MS.KEY_UNLOCK_END) /
        (PORTAL_TIMELINE_MS.DOOR_OPEN_END - PORTAL_TIMELINE_MS.KEY_UNLOCK_END),
    );
    const openEase = easeInOutCubic(rawT);
    const slitPulse = Math.sin(rawT * Math.PI);
    const fairyExitT = easeOutCubic(clamp01(rawT / 0.65));

    const fairyPos = evalCubicBezier(
      fairyHover,
      { x: fairyHover.x - 24, y: fairyHover.y - 40 },
      { x: fairyExit.x + 12, y: fairyExit.y + 32 },
      fairyExit,
      fairyExitT,
    );

    return {
      phase,
      fairyPos,
      fairyScale: (isCompact ? 0.78 : 1) * (1 - 0.25 * fairyExitT),
      fairyOpacity: Math.max(0, 1 - fairyExitT * 1.15),
      fairyTiltDeg: -14 * fairyExitT,
      fairyWingFlap: wingFlap,
      wandTipPos: { x: fairyPos.x + wandOffsetX, y: fairyPos.y + wandOffsetY },
      wandSwingDeg: 18 * fairyExitT,
      keyPos: doorCenter,
      keyScale: 0,
      keyOpacity: 0,
      keyRotationDeg: 90,
      keyTurnProgress: 1,
      keyInserted: true,
      starPos: {
        x: doorCenter.x,
        y: doorCenter.y - rawT * height * 0.03,
      },
      starScale: 0.65 + 0.62 * easeOutCubic(rawT) + 0.22 * slitPulse,
      starOpacity: Math.min(1, 0.75 + rawT * 1.2),
      starRotationDeg: 120 + rawT * 240,
      doorOpenAngleDeg: openEase * 108,
      slitGlowIntensity: 0.85 + 0.45 * slitPulse,
      slitWidthRatio: 0.04 + 0.96 * openEase,
      portalScale: 1 + 0.14 * openEase,
      portalOpacity: 1 - clamp01((rawT - 0.72) / 0.28) * 0.35,
      apexBurstProgress: 0,
      shouldIgnite3DStar: false,
    };
  }

  // Act 4: Star glides through the pitch-dark interior along a graceful S-curve right to the 3D tree apex
  if (phase === 'star-ascend') {
    const rawT = clamp01(
      (elapsedMs - PORTAL_TIMELINE_MS.DOOR_OPEN_END) /
        (PORTAL_TIMELINE_MS.STAR_ASCEND_END - PORTAL_TIMELINE_MS.DOOR_OPEN_END),
    );
    const flightEase = easeInOutCubic(rawT);
    const starPos = evalCubicBezier(
      { x: doorCenter.x, y: doorCenter.y - height * 0.03 },
      p1Out,
      p2Out,
      apexTarget,
      flightEase,
    );
    const portalFade = easeOutCubic(clamp01(rawT / 0.55));
    return {
      phase,
      fairyPos: fairyExit,
      fairyScale: 0,
      fairyOpacity: 0,
      fairyTiltDeg: 0,
      fairyWingFlap: 0.5,
      wandTipPos: fairyExit,
      wandSwingDeg: 0,
      keyPos: doorCenter,
      keyScale: 0,
      keyOpacity: 0,
      keyRotationDeg: 90,
      keyTurnProgress: 1,
      keyInserted: true,
      starPos,
      starScale: 1.15 - 0.2 * flightEase + 0.18 * Math.sin(rawT * Math.PI),
      starOpacity: 1,
      starRotationDeg: 360 + rawT * 420,
      doorOpenAngleDeg: 108 + 14 * portalFade,
      slitGlowIntensity: Math.max(0, 0.85 * (1 - portalFade)),
      slitWidthRatio: 1,
      portalScale: 1.14 + 0.38 * portalFade,
      portalOpacity: Math.max(0, 0.65 * (1 - portalFade)),
      apexBurstProgress: 0,
      shouldIgnite3DStar: false,
    };
  }

  // Act 5: Star lands on top of the 3D tree and ignites the top-to-bottom illumination cascade
  if (phase === 'apex-ignite') {
    const rawT = clamp01(
      (elapsedMs - PORTAL_TIMELINE_MS.STAR_ASCEND_END) /
        (PORTAL_TIMELINE_MS.TOTAL_END - PORTAL_TIMELINE_MS.STAR_ASCEND_END),
    );
    return {
      phase,
      fairyPos: fairyExit,
      fairyScale: 0,
      fairyOpacity: 0,
      fairyTiltDeg: 0,
      fairyWingFlap: 0.5,
      wandTipPos: fairyExit,
      wandSwingDeg: 0,
      keyPos: doorCenter,
      keyScale: 0,
      keyOpacity: 0,
      keyRotationDeg: 90,
      keyTurnProgress: 1,
      keyInserted: true,
      starPos: apexTarget,
      starScale: 1.05 + 0.5 * easeOutCubic(rawT),
      starOpacity: Math.max(0, 1 - rawT * 1.15),
      starRotationDeg: 780 + rawT * 90,
      doorOpenAngleDeg: 122,
      slitGlowIntensity: 0,
      slitWidthRatio: 1,
      portalScale: 1.52,
      portalOpacity: 0,
      apexBurstProgress: rawT,
      shouldIgnite3DStar: true,
    };
  }

  return {
    phase: 'done',
    fairyPos: fairyExit,
    fairyScale: 0,
    fairyOpacity: 0,
    fairyTiltDeg: 0,
    fairyWingFlap: 0.5,
    wandTipPos: fairyExit,
    wandSwingDeg: 0,
    keyPos: doorCenter,
    keyScale: 0,
    keyOpacity: 0,
    keyRotationDeg: 90,
    keyTurnProgress: 1,
    keyInserted: true,
    starPos: apexTarget,
    starScale: 0,
    starOpacity: 0,
    starRotationDeg: 870,
    doorOpenAngleDeg: 122,
    slitGlowIntensity: 0,
    slitWidthRatio: 1,
    portalScale: 1.52,
    portalOpacity: 0,
    apexBurstProgress: 1,
    shouldIgnite3DStar: true,
  };
}
