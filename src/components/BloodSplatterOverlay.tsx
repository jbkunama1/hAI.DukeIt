import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { GamePhase } from '../game/types';

export interface PlayerDamageVisualEvent {
  /** Normalized severity (0.2 = chip hit, 1.0+ = heavy rocket/slug/psi blast) */
  severity: number;
  /** Screen-space lateral direction of attacker (-1 = left, 0 = front/back/unknown, +1 = right) */
  hitSide: number;
  /** Current player health ratio (0..1) */
  healthRatio: number;
}

export interface BloodSplatterOverlayHandle {
  triggerHit: (event: PlayerDamageVisualEvent) => void;
  syncState: (phase: GamePhase, healthRatio: number) => void;
  clear: () => void;
}

interface SplatterLobe {
  angle: number;
  dist: number;
  rx: number;
  ry: number;
}

interface SplatterDroplet {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  radius: number; // in CSS px at 1080p baseline, scaled to viewport
  lobes: SplatterLobe[];
  dripLength: number;
  maxDrip: number;
  dripSpeed: number;
  dripWidth: number;
  age: number;
  holdTime: number;
  fadeTime: number;
  baseAlpha: number;
  shade: number; // 0 = arterial bright crimson, 1 = deep dark venous red
  rotation: number;
}

interface SprayStreak {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  width: number;
  age: number;
  maxAge: number;
  alpha: number;
}

const MAX_SPLATTERS = 44;
const MAX_STREAKS = 56;

function pickPerimeterSpot(hitSide: number): { x: number; y: number } {
  // Keep central aiming zone clear while biasing splatters strongly toward the hit direction
  const roll = Math.random();
  if (Math.abs(hitSide) > 0.25 && roll < 0.76) {
    // Biased to left or right edge matching incoming damage direction
    const onRight = hitSide > 0;
    const edgeDepth = 0.03 + Math.random() * 0.23;
    return {
      x: onRight ? 1 - edgeDepth : edgeDepth,
      y: 0.06 + Math.random() * 0.82,
    };
  }

  // Otherwise distribute around all 4 screen borders/corners (avoiding center crosshair)
  const border = Math.floor(Math.random() * 4);
  if (border === 0) {
    // Top edge
    return { x: 0.06 + Math.random() * 0.88, y: 0.03 + Math.random() * 0.2 };
  }
  if (border === 1) {
    // Bottom edge (above steel HUD bar)
    return { x: 0.06 + Math.random() * 0.88, y: 0.72 + Math.random() * 0.17 };
  }
  if (border === 2) {
    // Left edge
    return { x: 0.03 + Math.random() * 0.21, y: 0.08 + Math.random() * 0.78 };
  }
  // Right edge
  return { x: 0.76 + Math.random() * 0.21, y: 0.08 + Math.random() * 0.78 };
}

function buildLobes(radius: number): SplatterLobe[] {
  const count = 5 + Math.floor(Math.random() * 5);
  const lobes: SplatterLobe[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
    lobes.push({
      angle,
      dist: radius * (0.45 + Math.random() * 0.75),
      rx: radius * (0.32 + Math.random() * 0.44),
      ry: radius * (0.24 + Math.random() * 0.36),
    });
  }
  return lobes;
}

export const BloodSplatterOverlay = React.forwardRef<BloodSplatterOverlayHandle>(
  function BloodSplatterOverlay(_props, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const splattersRef = useRef<SplatterDroplet[]>([]);
    const streaksRef = useRef<SprayStreak[]>([]);
    const phaseRef = useRef<GamePhase>('title');
    const healthRatioRef = useRef<number>(1);
    const hitFlashRef = useRef<number>(0);
    const hitFlashSideRef = useRef<number>(0);
    const rafIdRef = useRef<number>(0);
    const lastTsRef = useRef<number>(0);

    const stopLoop = () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };

    const drawFrame = (ts: number) => {
      rafIdRef.current = 0;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dt = lastTsRef.current ? Math.min(0.05, Math.max(0.001, (ts - lastTsRef.current) / 1000)) : 0.016;
      lastTsRef.current = ts;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (phaseRef.current !== 'playing') {
        splattersRef.current.length = 0;
        streaksRef.current.length = 0;
        hitFlashRef.current = 0;
        return;
      }

      const scale = Math.min(w, h) / 720;

      // 1. Directional arterial impact vignette burst (rapid snap, smooth fade)
      if (hitFlashRef.current > 0.005) {
        hitFlashRef.current = Math.max(0, hitFlashRef.current - dt * 2.4);
        const sideShift = hitFlashSideRef.current * w * 0.18;
        const cx = w * 0.5 - sideShift;
        const cy = h * 0.5;
        const grad = ctx.createRadialGradient(
          cx,
          cy,
          Math.min(w, h) * 0.22,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.72,
        );
        const a = hitFlashRef.current * 0.44;
        grad.addColorStop(0, 'rgba(130, 0, 0, 0)');
        grad.addColorStop(0.62, `rgba(150, 8, 12, ${a * 0.45})`);
        grad.addColorStop(1, `rgba(185, 12, 16, ${a})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Low-health pulsing blood-rimmed perimeter warning (<= 30% HP)
      const hp = healthRatioRef.current;
      const lowHpActive = hp > 0 && hp <= 0.3;
      if (lowHpActive) {
        const urgency = (0.3 - hp) / 0.3;
        const pulse = 0.55 + 0.45 * Math.sin(ts * 0.0075);
        const edgeAlpha = (0.14 + urgency * 0.24) * pulse;
        const grad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.32,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.7,
        );
        grad.addColorStop(0, 'rgba(95, 0, 4, 0)');
        grad.addColorStop(0.7, `rgba(120, 4, 8, ${edgeAlpha * 0.4})`);
        grad.addColorStop(1, `rgba(145, 6, 10, ${edgeAlpha})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Fast radial blood spray streaks flying across the lens on impact
      const streaks = streaksRef.current;
      for (let i = streaks.length - 1; i >= 0; i--) {
        const st = streaks[i];
        st.age += dt;
        if (st.age >= st.maxAge) {
          streaks.splice(i, 1);
          continue;
        }
        const progress = st.age / st.maxAge;
        const alpha = st.alpha * (1 - progress * progress);
        const sx = (st.x + st.vx * st.age) * w;
        const sy = (st.y + st.vy * st.age) * h;
        const dirLen = Math.max(0.001, Math.hypot(st.vx, st.vy));
        const tx = sx - (st.vx / dirLen) * st.len * scale;
        const ty = sy - (st.vy / dirLen) * st.len * scale;

        ctx.strokeStyle = `rgba(165, 10, 14, ${alpha})`;
        ctx.lineWidth = st.width * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      // 4. Organic coagulating blood splatters + gravity-driven drips
      const splatters = splattersRef.current;
      for (let i = splatters.length - 1; i >= 0; i--) {
        const sp = splatters[i];
        sp.age += dt;
        const totalLife = sp.holdTime + sp.fadeTime;
        if (sp.age >= totalLife) {
          splatters.splice(i, 1);
          continue;
        }

        // Smooth viscous gravity drip along the lens
        if (sp.maxDrip > 0 && sp.dripLength < sp.maxDrip) {
          const dripEase = 1 - sp.dripLength / sp.maxDrip;
          sp.dripLength = Math.min(sp.maxDrip, sp.dripLength + sp.dripSpeed * (0.25 + dripEase) * dt);
        }

        // Quick 70ms splat pop-in, steady hold, then smooth fade-out
        const popIn = Math.min(1, sp.age / 0.065);
        const fadeOut = sp.age > sp.holdTime ? 1 - (sp.age - sp.holdTime) / sp.fadeTime : 1;
        const alpha = sp.baseAlpha * popIn * fadeOut * fadeOut;
        if (alpha <= 0.004) continue;

        const cx = sp.x * w;
        const cy = sp.y * h;
        const r = sp.radius * scale * (0.85 + 0.15 * popIn);

        const red = Math.round(158 - sp.shade * 48);
        const green = Math.round(10 - sp.shade * 6);
        const blue = Math.round(14 - sp.shade * 6);
        const coreColor = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
        const darkRim = `rgba(${Math.round(red * 0.52)}, 2, 4, ${alpha * 0.9})`;

        // Gravity drip tail hanging downward from splat core
        if (sp.dripLength > 1) {
          const dripPx = sp.dripLength * scale;
          const dw = sp.dripWidth * scale;
          ctx.fillStyle = coreColor;
          ctx.beginPath();
          ctx.moveTo(cx - dw * 0.65, cy + r * 0.2);
          ctx.quadraticCurveTo(cx - dw * 0.42, cy + dripPx * 0.6, cx - dw * 0.3, cy + dripPx);
          ctx.arc(cx, cy + dripPx, dw * 0.52, Math.PI, 0, true);
          ctx.quadraticCurveTo(cx + dw * 0.42, cy + dripPx * 0.6, cx + dw * 0.65, cy + r * 0.2);
          ctx.closePath();
          ctx.fill();
        }

        // Dark outer coagulated shadow + organic irregular splatter lobes
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sp.rotation);

        ctx.fillStyle = darkRim;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.06, r * 0.96, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();

        for (const lobe of sp.lobes) {
          const lx = Math.cos(lobe.angle) * lobe.dist * scale;
          const ly = Math.sin(lobe.angle) * lobe.dist * scale;
          ctx.beginPath();
          ctx.ellipse(lx, ly, lobe.rx * scale, lobe.ry * scale, lobe.angle, 0, Math.PI * 2);
          ctx.fill();
        }

        // Wet specular crimson glint on fresh droplets
        if (sp.age < sp.holdTime * 0.85) {
          ctx.fillStyle = `rgba(245, 90, 96, ${alpha * 0.28})`;
          ctx.beginPath();
          ctx.ellipse(-r * 0.26, -r * 0.24, r * 0.34, r * 0.19, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Keep animating only while active splatters, streaks, flash, or low-HP pulse exist
      if (
        splatters.length > 0 ||
        streaks.length > 0 ||
        hitFlashRef.current > 0.005 ||
        lowHpActive
      ) {
        rafIdRef.current = requestAnimationFrame(drawFrame);
      } else {
        lastTsRef.current = 0;
      }
    };

    const ensureLoop = () => {
      if (!rafIdRef.current) {
        lastTsRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame(drawFrame);
      }
    };

    useImperativeHandle(ref, () => ({
      triggerHit(event: PlayerDamageVisualEvent) {
        if (phaseRef.current !== 'playing') return;
        healthRatioRef.current = event.healthRatio;
        const sev = Math.max(0.25, Math.min(1.5, event.severity));

        // Spike directional impact vignette flash
        hitFlashRef.current = Math.min(1, hitFlashRef.current + 0.38 + sev * 0.45);
        hitFlashSideRef.current = event.hitSide;

        // Spawn severity-scaled cluster of organic blood splatters along hit edge/perimeter
        const splatCount = Math.round(4 + sev * 7);
        const splatters = splattersRef.current;
        for (let i = 0; i < splatCount; i++) {
          const spot = pickPerimeterSpot(event.hitSide);
          const isMajor = i < 2 + Math.floor(sev * 2);
          const radius = isMajor
            ? (16 + Math.random() * 24) * (0.78 + sev * 0.36)
            : (5 + Math.random() * 11) * (0.8 + sev * 0.25);

          splatters.push({
            x: spot.x,
            y: spot.y,
            radius,
            lobes: buildLobes(radius),
            dripLength: 0,
            maxDrip: isMajor && Math.random() < 0.72 ? 28 + Math.random() * 88 * sev : 0,
            dripSpeed: 22 + Math.random() * 34,
            dripWidth: Math.max(2.6, radius * (0.16 + Math.random() * 0.14)),
            age: 0,
            holdTime: (isMajor ? 0.85 : 0.45) + Math.random() * (0.6 + sev * 0.55),
            fadeTime: (isMajor ? 1.55 : 0.95) + Math.random() * 0.85,
            baseAlpha: Math.min(0.88, (isMajor ? 0.58 : 0.48) + sev * 0.22),
            shade: Math.random() * 0.85,
            rotation: Math.random() * Math.PI * 2,
          });
        }
        if (splatters.length > MAX_SPLATTERS) {
          splatters.splice(0, splatters.length - MAX_SPLATTERS);
        }

        // Spawn fast arterial spray streaks shooting across the impact side
        const streakCount = Math.round(6 + sev * 8);
        const streaks = streaksRef.current;
        for (let i = 0; i < streakCount; i++) {
          const spot = pickPerimeterSpot(event.hitSide);
          const outAngle =
            Math.abs(event.hitSide) > 0.25
              ? (event.hitSide > 0 ? Math.PI : 0) + (Math.random() - 0.5) * 1.35
              : Math.atan2(spot.y - 0.5, spot.x - 0.5) + (Math.random() - 0.5) * 0.9;
          const speed = 0.28 + Math.random() * 0.55 * sev;
          streaks.push({
            x: spot.x,
            y: spot.y,
            vx: Math.cos(outAngle) * speed,
            vy: Math.sin(outAngle) * speed + 0.08,
            len: 14 + Math.random() * 34 * sev,
            width: 1.5 + Math.random() * 2.8,
            age: 0,
            maxAge: 0.16 + Math.random() * 0.22,
            alpha: 0.55 + Math.random() * 0.35,
          });
        }
        if (streaks.length > MAX_STREAKS) {
          streaks.splice(0, streaks.length - MAX_STREAKS);
        }

        ensureLoop();
      },

      syncState(phase: GamePhase, healthRatio: number) {
        const prevPhase = phaseRef.current;
        phaseRef.current = phase;
        healthRatioRef.current = healthRatio;

        if (phase !== 'playing') {
          splattersRef.current.length = 0;
          streaksRef.current.length = 0;
          hitFlashRef.current = 0;
          stopLoop();
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
          return;
        }

        if (prevPhase !== 'playing' || (healthRatio > 0 && healthRatio <= 0.3)) {
          ensureLoop();
        }
      },

      clear() {
        splattersRef.current.length = 0;
        streaksRef.current.length = 0;
        hitFlashRef.current = 0;
        stopLoop();
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      },
    }));

    useEffect(() => {
      const resize = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        // Cap DPR at 1.5 for crisp splatters without heavy fill-rate cost
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
        canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      };
      resize();
      window.addEventListener('resize', resize);
      return () => {
        window.removeEventListener('resize', resize);
        stopLoop();
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[8] w-full h-full"
      />
    );
  },
);
