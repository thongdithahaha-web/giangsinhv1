import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  PORTAL_TIMELINE_MS,
  evaluatePortalFrame,
  type Point2D,
  type PortalFrameState,
} from '../utils/fairyPortalMath';
import { FairySprite, GoldenKeySprite } from './FairyWandSprites';

interface FairyPortalIntroProps {
  getApexScreenPosition: () => Point2D;
  onStartSequence: () => void;
  onApexIgnite: () => void;
  onComplete: () => void;
}

interface TrailSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hue: number;
}

interface AmbientStar {
  id: number;
  leftPct: number;
  topPct: number;
  size: number;
  delay: number;
  duration: number;
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotationRad: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rotationRad + (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export const FairyPortalIntro: React.FC<FairyPortalIntroProps> = ({
  getApexScreenPosition,
  onStartSequence,
  onApexIgnite,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const startedAtRef = useRef<number | null>(null);
  const ignitedRef = useRef(false);
  const completedRef = useRef(false);
  const sparksRef = useRef<TrailSpark[]>([]);
  const lastStarPosRef = useRef<Point2D | null>(null);
  const keyholeRef = useRef<HTMLDivElement | null>(null);
  const keyholeCenterRef = useRef<Point2D | undefined>(undefined);
  const keyConjureBurstDoneRef = useRef(false);
  const keyInsertBurstDoneRef = useRef(false);
  const keyholeBurstDoneRef = useRef(false);
  const apexBurstDoneRef = useRef(false);

  const [started, setStarted] = useState(false);
  const [typedSubtitleCount, setTypedSubtitleCount] = useState(0);
  const [frame, setFrame] = useState<PortalFrameState>(() =>
    evaluatePortalFrame(
      -1,
      {
        width: typeof window !== 'undefined' ? window.innerWidth : 1440,
        height: typeof window !== 'undefined' ? window.innerHeight : 900,
      },
      { x: 720, y: 110 },
    ),
  );

  const titleText = 'Merry Christmas';
  const subtitleText = 'Mở cánh cổng cổ tích để đón ngôi sao thắp sáng đêm Noel';
  const titleHeadingRef = useRef<HTMLHeadingElement | null>(null);

  // Deterministic ambient midnight snow-stars behind the storybook doorway
  const ambientStars = useMemo<AmbientStar[]>(
    () =>
      Array.from({ length: 42 }, (_, idx) => ({
        id: idx,
        leftPct: ((idx * 37 + 13) % 96) + 2,
        topPct: ((idx * 53 + 7) % 92) + 4,
        size: (idx % 3) + 1.5,
        delay: (idx % 7) * 0.42,
        duration: 2.4 + (idx % 5) * 0.55,
      })),
    [],
  );

  // Typewriter reveal for the storybook subtitle right as "Merry Christmas" finishes sweeping in
  useEffect(() => {
    if (started) return;
    let charIdx = 0;
    let timerId = 0;

    const startTimer = window.setTimeout(() => {
      const step = () => {
        charIdx += 1;
        setTypedSubtitleCount(charIdx);
        if (charIdx < subtitleText.length) {
          timerId = window.setTimeout(step, 32);
        }
      };
      step();
    }, 1180);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(timerId);
    };
  }, [started, subtitleText.length]);

  const triggerEnter = useCallback(() => {
    if (startedAtRef.current !== null) return;
    const rect = keyholeRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      keyholeCenterRef.current = {
        x: rect.left + rect.width * 0.5,
        y: rect.top + rect.height * 0.5,
      };
    }
    startedAtRef.current = performance.now();
    setStarted(true);
    onStartSequence();
  }, [onStartSequence]);

  const handleSkip = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    cancelAnimationFrame(rafRef.current);
    if (!ignitedRef.current) {
      ignitedRef.current = true;
      onApexIgnite();
    }
    onComplete();
  }, [onApexIgnite, onComplete]);

  // Press Enter / Space on idle screen to open the portal immediately
  useEffect(() => {
    if (started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerEnter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, triggerEnter]);

  // Idle enchanted stardust: golden fairy comet sweeps across "Merry Christmas" as it writes itself, plus drifting gold motes
  useEffect(() => {
    if (started) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!canvas || !ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const mountTs = performance.now();
    let lastTs = mountTs;
    const motes = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 97 + 41) % 100) / 100,
      y: ((i * 61 + 19) % 100) / 100,
      vy: 0.012 + (i % 5) * 0.0045,
      sway: 0.4 + (i % 4) * 0.3,
      phase: i * 0.85,
      size: 1.2 + (i % 3) * 0.9,
    }));
    const idleSparks: TrailSpark[] = [];
    let rafId = 0;

    const tickIdle = (now: number) => {
      const elapsedSec = (now - mountTs) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const w = window.innerWidth;
      const h = window.innerHeight;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Drifting golden fairytale dust motes rising gently across the night sky
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.y -= m.vy * dt;
        if (m.y < -0.04) m.y = 1.04;
        const mx = m.x * w + Math.sin(elapsedSec * m.sway + m.phase) * 16;
        const my = m.y * h;
        const twinkle = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.1 + m.phase));
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, m.size * 4.2);
        g.addColorStop(0, `rgba(255, 251, 232, ${twinkle * 0.85})`);
        g.addColorStop(0.5, `rgba(253, 224, 71, ${twinkle * 0.45})`);
        g.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(mx, my, m.size * 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Luminous golden writing-comet sweeping across "Merry Christmas" (0.42s -> 1.95s)
      if (elapsedSec >= 0.4 && elapsedSec <= 2.1) {
        const sweepP = Math.min(1, Math.max(0, (elapsedSec - 0.4) / 1.48));
        const rect = titleHeadingRef.current?.getBoundingClientRect();
        const leftX = rect ? rect.left - 10 : w * 0.34;
        const rightX = rect ? rect.right + 10 : w * 0.66;
        const midY = rect ? rect.top + rect.height * 0.5 : h * 0.21;
        const cx = leftX + (rightX - leftX) * sweepP;
        const cy = midY + Math.sin(sweepP * Math.PI * 3.5) * 9;

        if (sweepP < 0.99) {
          for (let k = 0; k < 3; k++) {
            idleSparks.push({
              x: cx + (Math.random() - 0.5) * 10,
              y: cy + (Math.random() - 0.5) * 10,
              vx: (Math.random() - 0.65) * 44,
              vy: 10 + Math.random() * 28,
              size: 1.5 + Math.random() * 2.8,
              life: 0,
              maxLife: 0.48 + Math.random() * 0.42,
              hue: 42 + Math.random() * 14,
            });
          }
        }

        const cometFade = sweepP > 0.84 ? Math.max(0, 1 - (sweepP - 0.84) / 0.16) : Math.min(1, sweepP / 0.12);
        if (cometFade > 0.02) {
          const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
          halo.addColorStop(0, `rgba(255, 255, 245, ${0.95 * cometFade})`);
          halo.addColorStop(0.35, `rgba(253, 224, 71, ${0.65 * cometFade})`);
          halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, cy, 34, 0, Math.PI * 2);
          ctx.fill();

          drawFivePointStar(ctx, cx, cy, 9.5, 4.2, elapsedSec * 4.2);
          ctx.fillStyle = `rgba(255, 253, 232, ${cometFade})`;
          ctx.fill();
        }
      }

      // Render & age writing sparks
      const alive: TrailSpark[] = [];
      for (let i = 0; i < idleSparks.length; i++) {
        const sp = idleSparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) continue;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.96;
        const a = 1 - sp.life / sp.maxLife;
        const r = sp.size * (0.45 + 0.55 * a);
        const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r * 2.8);
        sg.addColorStop(0, `rgba(255, 253, 232, ${a})`);
        sg.addColorStop(0.5, `hsla(${sp.hue}, 100%, 66%, ${a * 0.8})`);
        sg.addColorStop(1, `hsla(${sp.hue}, 100%, 50%, 0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 2.8, 0, Math.PI * 2);
        ctx.fill();
        alive.push(sp);
      }
      idleSparks.length = 0;
      idleSparks.push(...alive);

      ctx.restore();
      rafId = requestAnimationFrame(tickIdle);
    };

    rafId = requestAnimationFrame(tickIdle);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [started]);

  // Run smooth 60fps star flight, stardust trail, and keyhole/apex burst canvas loop
  useEffect(() => {
    if (!started) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    const resizeCanvas = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    let lastTick = performance.now();

    const spawnBurst = (cx: number, cy: number, count: number, speedMin: number, speedMax: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        sparksRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          size: 2.2 + Math.random() * 4.2,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.55,
          hue: 40 + Math.random() * 16,
        });
      }
    };

    const tick = (now: number) => {
      const startTs = startedAtRef.current ?? now;
      const elapsedMs = now - startTs;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
      lastTick = now;

      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const apex = getApexScreenPosition();
      const lockCenter = keyholeCenterRef.current ?? { x: viewport.width * 0.5, y: viewport.height * 0.52 };
      const nextFrame = evaluatePortalFrame(elapsedMs, viewport, apex, lockCenter);
      setFrame(nextFrame);

      // Burst 1: Golden sparkle puff when the fairy's wand conjures the royal key
      if (nextFrame.keyOpacity > 0.35 && !keyConjureBurstDoneRef.current) {
        keyConjureBurstDoneRef.current = true;
        spawnBurst(nextFrame.keyPos.x, nextFrame.keyPos.y, 24, 38, 155);
      }

      // Burst 2: Lock click spark flash the moment the golden key enters the keyhole
      if (nextFrame.keyInserted && !keyInsertBurstDoneRef.current) {
        keyInsertBurstDoneRef.current = true;
        spawnBurst(lockCenter.x, lockCenter.y, 20, 45, 160);
      }

      // Burst 3: Brilliant golden radial burst as the key finishes turning & doors unlock
      if (elapsedMs >= PORTAL_TIMELINE_MS.KEY_UNLOCK_END && !keyholeBurstDoneRef.current) {
        keyholeBurstDoneRef.current = true;
        spawnBurst(lockCenter.x, lockCenter.y, 38, 70, 265);
      }

      // Ignite the real 3D tree apex star the instant the flying star lands on top
      if (nextFrame.shouldIgnite3DStar && !ignitedRef.current) {
        ignitedRef.current = true;
        onApexIgnite();
      }
      if (nextFrame.shouldIgnite3DStar && !apexBurstDoneRef.current) {
        apexBurstDoneRef.current = true;
        spawnBurst(apex.x, apex.y, 44, 70, 290);
      }

      // Draw stardust trail & luminous flying 5-point star onto full-screen 2D canvas
      if (ctx) {
        ctx.clearRect(0, 0, viewport.width, viewport.height);

        // Emit fairy wing stardust & magic wand conjuring beam particles during Acts 1-3
        if (nextFrame.fairyOpacity > 0.15) {
          // Delicate fairy wing trail
          for (let i = 0; i < 2; i++) {
            sparksRef.current.push({
              x: nextFrame.fairyPos.x - 16 + (Math.random() - 0.5) * 26,
              y: nextFrame.fairyPos.y + (Math.random() - 0.5) * 28,
              vx: -18 + (Math.random() - 0.5) * 32,
              vy: 14 + Math.random() * 26,
              size: 1.3 + Math.random() * 2.4,
              life: 0,
              maxLife: 0.45 + Math.random() * 0.4,
              hue: 44 + Math.random() * 14,
            });
          }

          // Magic wand tip sparks streaming toward the conjured golden key
          if (nextFrame.phase === 'fairy-conjure' || nextFrame.phase === 'key-unlock') {
            const target = nextFrame.keyPos;
            for (let i = 0; i < 3; i++) {
              const mix = Math.random();
              const wx = nextFrame.wandTipPos.x + (target.x - nextFrame.wandTipPos.x) * mix * 0.72;
              const wy = nextFrame.wandTipPos.y + (target.y - nextFrame.wandTipPos.y) * mix * 0.72;
              sparksRef.current.push({
                x: wx + (Math.random() - 0.5) * 10,
                y: wy + (Math.random() - 0.5) * 10,
                vx: (target.x - nextFrame.wandTipPos.x) * 0.55 + (Math.random() - 0.5) * 32,
                vy: (target.y - nextFrame.wandTipPos.y) * 0.55 + (Math.random() - 0.5) * 32,
                size: 1.5 + Math.random() * 3.0,
                life: 0,
                maxLife: 0.38 + Math.random() * 0.36,
                hue: 40 + Math.random() * 18,
              });
            }
          }
        }

        // Emit trail sparks along star movement during door-open & star-ascend phases
        if (
          nextFrame.starOpacity > 0.08 &&
          (nextFrame.phase === 'door-open' || nextFrame.phase === 'star-ascend')
        ) {
          const prev = lastStarPosRef.current ?? nextFrame.starPos;
          const emitCount = nextFrame.phase === 'door-open' ? 2 : 5;
          for (let i = 0; i < emitCount; i++) {
            const mix = (i + 1) / emitCount;
            const sx = prev.x + (nextFrame.starPos.x - prev.x) * mix + (Math.random() - 0.5) * 10;
            const sy = prev.y + (nextFrame.starPos.y - prev.y) * mix + (Math.random() - 0.5) * 10;
            sparksRef.current.push({
              x: sx,
              y: sy,
              vx: (Math.random() - 0.5) * 38,
              vy: 14 + Math.random() * 34,
              size: 1.5 + Math.random() * 3.4,
              life: 0,
              maxLife: 0.48 + Math.random() * 0.45,
              hue: 42 + Math.random() * 14,
            });
          }
          lastStarPosRef.current = nextFrame.starPos;
        }

        // Update & draw sparks
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const surviving: TrailSpark[] = [];
        for (let i = 0; i < sparksRef.current.length; i++) {
          const sp = sparksRef.current[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) continue;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= 0.96;
          sp.vy *= 0.96;
          const alpha = 1 - sp.life / sp.maxLife;
          const r = sp.size * (0.4 + 0.6 * alpha);

          const grad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r * 2.8);
          grad.addColorStop(0, `rgba(255, 253, 232, ${alpha})`);
          grad.addColorStop(0.45, `hsla(${sp.hue}, 100%, 66%, ${alpha * 0.85})`);
          grad.addColorStop(1, `hsla(${sp.hue}, 100%, 50%, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r * 2.8, 0, Math.PI * 2);
          ctx.fill();
          surviving.push(sp);
        }
        sparksRef.current = surviving;

        // Draw apex starburst shockwave flare right over the 3D tree topper
        if (nextFrame.phase === 'apex-ignite' && nextFrame.apexBurstProgress < 1) {
          const bp = nextFrame.apexBurstProgress;
          const ringAlpha = Math.max(0, 1 - bp);
          const ringR = 20 + bp * 155;
          const flareGrad = ctx.createRadialGradient(apex.x, apex.y, 2, apex.x, apex.y, ringR);
          flareGrad.addColorStop(0, `rgba(255, 255, 245, ${ringAlpha * 0.95})`);
          flareGrad.addColorStop(0.28, `rgba(254, 240, 138, ${ringAlpha * 0.72})`);
          flareGrad.addColorStop(0.65, `rgba(245, 158, 11, ${ringAlpha * 0.25})`);
          flareGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = flareGrad;
          ctx.beginPath();
          ctx.arc(apex.x, apex.y, ringR, 0, Math.PI * 2);
          ctx.fill();

          // Crisp expanding golden halo ring
          ctx.strokeStyle = `rgba(254, 243, 199, ${ringAlpha * 0.75})`;
          ctx.lineWidth = Math.max(1, 3.5 * ringAlpha);
          ctx.beginPath();
          ctx.arc(apex.x, apex.y, 14 + bp * 115, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw the flying 5-point Fairy Star itself
        if (nextFrame.starOpacity > 0.01 && nextFrame.starScale > 0.01) {
          const { x, y } = nextFrame.starPos;
          const outerR = 20 * nextFrame.starScale;
          const innerR = 8.4 * nextFrame.starScale;
          const haloR = outerR * 3.8;

          const halo = ctx.createRadialGradient(x, y, 2, x, y, haloR);
          halo.addColorStop(0, `rgba(255, 254, 240, ${0.95 * nextFrame.starOpacity})`);
          halo.addColorStop(0.32, `rgba(253, 224, 71, ${0.72 * nextFrame.starOpacity})`);
          halo.addColorStop(0.68, `rgba(245, 158, 11, ${0.22 * nextFrame.starOpacity})`);
          halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(x, y, haloR, 0, Math.PI * 2);
          ctx.fill();

          // Cross lens-flare streaks
          ctx.strokeStyle = `rgba(255, 251, 235, ${0.65 * nextFrame.starOpacity})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - outerR * 2.4, y);
          ctx.lineTo(x + outerR * 2.4, y);
          ctx.moveTo(x, y - outerR * 2.4);
          ctx.lineTo(x, y + outerR * 2.4);
          ctx.stroke();

          // Crisp golden star body
          drawFivePointStar(ctx, x, y, outerR, innerR, (nextFrame.starRotationDeg * Math.PI) / 180);
          ctx.fillStyle = `rgba(255, 251, 220, ${nextFrame.starOpacity})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(251, 191, 36, ${nextFrame.starOpacity})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (elapsedMs >= PORTAL_TIMELINE_MS.TOTAL_END) {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [started, getApexScreenPosition, onApexIgnite, onComplete]);

  const titleVisible = frame.phase === 'idle';
  const showPortalLayer = frame.portalOpacity > 0.01;
  const slitGlow = Math.min(1.4, frame.slitGlowIntensity);

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden"
      data-portal-phase={frame.phase}
      style={{ pointerEvents: frame.phase === 'done' ? 'none' : 'auto' }}
    >
      {/* Storybook Night Backdrop & 3D Double Portal Door */}
      {showPortalLayer && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            opacity: frame.portalOpacity,
            transform: `scale(${frame.portalScale})`,
            transformOrigin: 'center 52%',
            willChange: 'transform, opacity',
          }}
        >
          {/* Opaque midnight fairytale backdrop hides the 3D tree until the doors swing open */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, #0a1226 0%, #050915 48%, #02040a 85%)',
              opacity: Math.max(0, 1 - Math.pow(frame.doorOpenAngleDeg / 92, 0.85)),
            }}
          />

          {/* Subtle ambient twinkling winter stars on the closed storybook sky */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{ opacity: Math.max(0, 1 - frame.doorOpenAngleDeg / 75) }}
          >
            {ambientStars.map((st) => (
              <span
                key={st.id}
                className="portal-twinkle absolute rounded-full bg-amber-100"
                style={{
                  left: `${st.leftPct}%`,
                  top: `${st.topPct}%`,
                  width: `${st.size}px`,
                  height: `${st.size}px`,
                  animationDelay: `${st.delay}s`,
                  animationDuration: `${st.duration}s`,
                }}
              />
            ))}
          </div>

          {/* Diagonal volumetric fairy god-rays fanning outward ONLY as the doors part */}
          {frame.doorOpenAngleDeg > 1.5 && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{
                opacity: Math.min(1, slitGlow) * Math.min(1, frame.doorOpenAngleDeg / 45),
                mixBlendMode: 'screen',
              }}
            >
              <div
                className="h-[92vh] w-[92vw] max-w-[1040px]"
                style={{
                  background:
                    'conic-gradient(from 210deg at 50% 52%, transparent 0deg, rgba(254,243,199,0.28) 18deg, transparent 36deg, rgba(253,224,71,0.34) 54deg, transparent 78deg, rgba(254,249,195,0.28) 104deg, transparent 132deg, rgba(251,191,36,0.25) 168deg, transparent 210deg, rgba(254,243,199,0.3) 252deg, transparent 295deg, rgba(253,224,71,0.26) 330deg, transparent 360deg)',
                  filter: 'blur(14px)',
                }}
              />
            </div>
          )}

          {/* Ornate Gothic Arched Storybook Portal Frame & 3D Hinged Double Doors */}
          <div className="relative z-10 flex flex-col items-center px-5">
            {/* Festive Fairy-Tale Typography Header with Animated Reveal */}
            <div
              className={`mb-5 max-w-2xl text-center transition-all duration-700 ease-out sm:mb-7 ${
                titleVisible
                  ? 'translate-y-0 opacity-100'
                  : '-translate-y-7 opacity-0 pointer-events-none'
              }`}
            >
              <p className="fairy-eyebrow-reveal text-[11px] font-semibold uppercase tracking-[0.34em] text-amber-300/85 sm:text-xs">
                Câu chuyện đêm Giáng Sinh
              </p>
              <h1
                ref={titleHeadingRef}
                aria-label={titleText}
                className="font-fairy mt-1.5 whitespace-nowrap text-[2.65rem] leading-tight font-bold italic tracking-wide sm:text-7xl"
              >
                {titleText.split(' ').map((word, wordIdx, words) => {
                  const charOffset = words
                    .slice(0, wordIdx)
                    .reduce((sum, w) => sum + w.length + 1, 0);
                  return (
                    <span
                      key={`w-${wordIdx}`}
                      className="inline-block whitespace-nowrap"
                      aria-hidden="true"
                    >
                      {Array.from(word).map((ch, localIdx) => {
                        const globalIdx = charOffset + localIdx;
                        return (
                          <span
                            key={`ch-${globalIdx}`}
                            className="fairy-char-reveal"
                            style={{
                              animationDelay: `${0.42 + globalIdx * 0.085}s, ${globalIdx * 0.14}s`,
                            }}
                          >
                            {ch}
                          </span>
                        );
                      })}
                      {wordIdx < words.length - 1 && (
                        <span className="inline-block w-[0.28em]">&nbsp;</span>
                      )}
                    </span>
                  );
                })}
              </h1>
              <p
                className="mx-auto mt-2 min-h-[1.5rem] max-w-md text-xs leading-relaxed font-medium text-amber-100/85 sm:text-sm"
                aria-label={subtitleText}
              >
                <span aria-hidden="true">{subtitleText.slice(0, typedSubtitleCount)}</span>
                {typedSubtitleCount > 0 && typedSubtitleCount < subtitleText.length && (
                  <span
                    aria-hidden="true"
                    className="animate-caret-blink ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                  />
                )}
              </p>
            </div>

            {/* 3D Portal Arch & Double Doors */}
            <div className="portal-stage-3d fairy-door-reveal relative h-[320px] w-[230px] sm:h-[410px] sm:w-[292px]">
              {/* Sculpted Golden Archway Outer Frame */}
              <div
                className="pointer-events-none absolute -inset-3 rounded-t-[160px] rounded-b-xl border-2 border-amber-400/55"
                style={{
                  boxShadow:
                    '0 0 36px rgba(245, 158, 11, 0.24), inset 0 0 24px rgba(251, 191, 36, 0.14)',
                }}
              />
              {/* Keystone Star Ornament at Top of Arch */}
              <div className="pointer-events-none absolute -top-6 left-1/2 z-20 -translate-x-1/2">
                <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
                  <polygon
                    points="18,2 22.2,12.2 33.2,13.1 24.8,20.2 27.4,31 18,25.2 8.6,31 11.2,20.2 2.8,13.1 13.8,12.2"
                    fill="#fde047"
                    stroke="#f59e0b"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>

              {/* Blinding Golden-White Vertical Light Slit strictly aligned inside the Archway Aperture */}
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden rounded-t-[146px] rounded-b-lg"
                style={{
                  opacity: Math.min(1, slitGlow),
                  mixBlendMode: 'screen',
                }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(8, Math.round(frame.slitWidthRatio * 290))}px`,
                    background:
                      'linear-gradient(180deg, rgba(254,240,138,0.2) 0%, rgba(255,253,238,0.98) 22%, rgba(255,255,244,1) 50%, rgba(253,224,71,0.96) 80%, rgba(245,158,11,0.28) 100%)',
                    boxShadow:
                      '0 0 32px 14px rgba(254, 240, 138, 0.9), 0 0 88px 34px rgba(251, 191, 36, 0.65)',
                    filter: 'blur(3px)',
                  }}
                />
              </div>

              {/* Door Aperture Container (clips arch cleanly while doors swing in 3D!) */}
              <div className="portal-stage-3d relative flex h-full w-full overflow-visible rounded-t-[146px] rounded-b-lg">
                {/* Left Ornate Door Leaf */}
                <div
                  className="portal-door-leaf relative h-full w-1/2 overflow-hidden rounded-tl-[146px] rounded-bl-lg border-y-2 border-l-2 border-r border-amber-400/50 bg-gradient-to-b from-[#131d38] via-[#0d152b] to-[#080d1c]"
                  style={{
                    transformOrigin: 'left center',
                    transform: `rotateY(${-frame.doorOpenAngleDeg}deg)`,
                    boxShadow: 'inset -6px 0 18px rgba(251, 191, 36, 0.14)',
                  }}
                >
                  {/* Carved golden inner arch molding */}
                  <div className="absolute inset-2.5 rounded-tl-[132px] rounded-bl border border-amber-300/30" />
                  <div className="absolute inset-x-4 top-[54%] bottom-4 rounded border border-amber-300/20 bg-amber-400/[0.03]" />
                  {/* Delicate corner star motif */}
                  <div className="absolute top-[28%] left-1/2 -translate-x-1/2 text-amber-300/40">
                    ✦
                  </div>
                  {/* Antique Brass Ring Handle spaced cleanly away from central crest */}
                  <div className="absolute top-[52%] right-7 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-amber-300/80 bg-amber-500/20 shadow-[0_0_10px_rgba(251,191,36,0.45)]" />
                </div>

                {/* Right Ornate Door Leaf */}
                <div
                  className="portal-door-leaf relative h-full w-1/2 overflow-hidden rounded-tr-[146px] rounded-br-lg border-y-2 border-r-2 border-l border-amber-400/50 bg-gradient-to-b from-[#131d38] via-[#0d152b] to-[#080d1c]"
                  style={{
                    transformOrigin: 'right center',
                    transform: `rotateY(${frame.doorOpenAngleDeg}deg)`,
                    boxShadow: 'inset 6px 0 18px rgba(251, 191, 36, 0.14)',
                  }}
                >
                  {/* Carved golden inner arch molding */}
                  <div className="absolute inset-2.5 rounded-tr-[132px] rounded-br border border-amber-300/30" />
                  <div className="absolute inset-x-4 top-[54%] bottom-4 rounded border border-amber-300/20 bg-amber-400/[0.03]" />
                  <div className="absolute top-[28%] left-1/2 -translate-x-1/2 text-amber-300/40" aria-hidden="true">
                    ✦
                  </div>
                  {/* Antique Brass Ring Handle spaced cleanly away from central crest */}
                  <div className="absolute top-[52%] left-7 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-amber-300/80 bg-amber-500/20 shadow-[0_0_10px_rgba(251,191,36,0.45)]" />
                </div>

                {/* Breathing Golden Hairline Light Seam & Central Keyhole Crest before Doors Open */}
                {frame.doorOpenAngleDeg < 8 && (
                  <>
                    <div
                      className="portal-seam-breathe pointer-events-none absolute top-4 bottom-2 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-gradient-to-b from-transparent via-amber-200 to-transparent"
                      style={{
                        boxShadow: '0 0 18px 4px rgba(253, 224, 71, 0.7)',
                        opacity: Math.max(0, 1 - frame.doorOpenAngleDeg / 8),
                      }}
                    />
                    <div
                      ref={keyholeRef}
                      className="pointer-events-none absolute top-[52%] left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-amber-300/80 bg-[#0c142b]/95"
                      style={{
                        opacity: Math.max(0, 1 - frame.doorOpenAngleDeg / 6),
                        boxShadow: frame.keyInserted
                          ? '0 0 34px 8px rgba(253, 224, 71, 0.85), inset 0 0 14px rgba(254, 240, 138, 0.75)'
                          : '0 0 24px rgba(251, 191, 36, 0.55)',
                      }}
                    >
                      {/* Classic Antique Keyhole Crest awaiting the Fairy's Golden Key */}
                      <svg width="20" height="24" viewBox="0 0 20 24" fill="none" aria-hidden="true">
                        <circle
                          cx="10"
                          cy="8.5"
                          r="4.2"
                          fill={frame.keyInserted ? '#fef08a' : '#fde047'}
                          fillOpacity={frame.keyInserted ? 0.98 : 0.88}
                        />
                        <path
                          d="M7.8 11.4 L12.2 11.4 L13.4 20.5 L6.6 20.5 Z"
                          fill={frame.keyInserted ? '#fef08a' : '#fde047'}
                          fillOpacity={frame.keyInserted ? 0.98 : 0.88}
                        />
                      </svg>
                    </div>
                  </>
                )}

                {/* Accessible transparent button hit-target over the closed doors */}
                {!started && (
                  <button
                    type="button"
                    onClick={triggerEnter}
                    aria-label="Mở cánh cổng cổ tích đêm Giáng Sinh"
                    className="absolute inset-0 z-10 cursor-pointer rounded-t-[146px] rounded-b-lg focus-visible:outline-2 focus-visible:outline-amber-300"
                  />
                )}
              </div>
            </div>

            {/* Clean Storybook Entry Action Button with Soft Golden Sheen */}
            <div
              className={`mt-6 transition-all duration-500 sm:mt-8 ${
                titleVisible
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-5 opacity-0 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={triggerEnter}
                className="fairy-cta-reveal relative flex h-11 items-center gap-2.5 overflow-hidden rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-amber-500/25 px-7 text-sm font-semibold tracking-wide text-amber-100 shadow-[0_0_26px_rgba(251,191,36,0.28)] transition-all hover:scale-[1.03] hover:border-amber-200 hover:bg-amber-400/30 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <span
                  aria-hidden="true"
                  className="fairy-cta-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-amber-100/35 to-transparent"
                />
                <Sparkles className="relative h-4 w-4 text-amber-300" />
                <span className="relative">Bước vào đêm Giáng Sinh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Animated Luminous Fairy holding Magic Wand & Conjured Royal Golden Key */}
      <FairySprite
        x={frame.fairyPos.x}
        y={frame.fairyPos.y}
        scale={frame.fairyScale}
        opacity={frame.fairyOpacity}
        tiltDeg={frame.fairyTiltDeg}
        wingFlap={frame.fairyWingFlap}
        wandSwingDeg={frame.wandSwingDeg}
      />
      <GoldenKeySprite
        x={frame.keyPos.x}
        y={frame.keyPos.y}
        scale={frame.keyScale}
        opacity={frame.keyOpacity}
        rotationDeg={frame.keyRotationDeg}
        isConjuring={frame.phase === 'fairy-conjure'}
        keyInserted={frame.keyInserted}
      />

      {/* Full-Viewport 2D Stardust Trail & Shooting Star Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-40 h-full w-full"
        aria-hidden="true"
      />

      {/* Discreet Skip button during cinematic animation */}
      {started && frame.phase !== 'done' && (
        <button
          type="button"
          onClick={handleSkip}
          className="fixed right-5 bottom-5 z-50 rounded-full border border-white/15 bg-[#0b101d]/70 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-amber-300/50 hover:text-amber-200"
        >
          Bỏ qua
        </button>
      )}
    </div>
  );
};
