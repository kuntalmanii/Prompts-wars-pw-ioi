'use client';

import { useEffect, useRef } from 'react';

interface RippleWave {
  x: number;
  y: number;
  startTime: number;
}

const GRID_STEP = 28;
const PROXIMITY_RADIUS = 180;
const AMBIENT_RADIUS = 210;
const RIPPLE_DURATION_MS = 700;
const RIPPLE_MAX_RADIUS = 420;
const RIPPLE_BAND_WIDTH = 64;
const CURSOR_LERP = 0.12;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function drawGridVertex(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    isMajor: boolean;
    rgba: string;
    arm: number;
    radius: number;
  },
): void {
  if (params.isMajor) {
    ctx.strokeStyle = params.rgba;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(params.x - params.arm, params.y);
    ctx.lineTo(params.x + params.arm, params.y);
    ctx.moveTo(params.x, params.y - params.arm);
    ctx.lineTo(params.x, params.y + params.arm);
    ctx.stroke();
    return;
  }

  ctx.fillStyle = params.rgba;
  ctx.beginPath();
  ctx.arc(params.x, params.y, params.radius, 0, Math.PI * 2);
  ctx.fill();
}

function computeCursorInfluence(
  baseX: number,
  baseY: number,
  smoothedX: number,
  smoothedY: number,
  pointerPresence: number,
): { influence: number; nudgeX: number; nudgeY: number } {
  if (pointerPresence <= 0.01) {
    return { influence: 0, nudgeX: 0, nudgeY: 0 };
  }
  const dx = baseX - smoothedX;
  const dy = baseY - smoothedY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= PROXIMITY_RADIUS * PROXIMITY_RADIUS) {
    return { influence: 0, nudgeX: 0, nudgeY: 0 };
  }

  const dist = Math.sqrt(distSq);
  const influence = smoothstep(1 - dist / PROXIMITY_RADIUS) * pointerPresence;
  if (dist <= 0.5) {
    return { influence, nudgeX: 0, nudgeY: 0 };
  }

  const push = influence * 2.6;
  return {
    influence,
    nudgeX: (dx / dist) * push,
    nudgeY: (dy / dist) * push,
  };
}

function computeRippleInfluence(
  baseX: number,
  baseY: number,
  nowMs: number,
  ripples: readonly RippleWave[],
): number {
  let maxInfluence = 0;
  for (const ripple of ripples) {
    const progress = clamp((nowMs - ripple.startTime) / RIPPLE_DURATION_MS, 0, 1);
    const waveRadius = progress * RIPPLE_MAX_RADIUS;
    const distToRing = Math.abs(
      Math.hypot(baseX - ripple.x, baseY - ripple.y) - waveRadius,
    );
    if (distToRing < RIPPLE_BAND_WIDTH) {
      const ringShape = smoothstep(1 - distToRing / RIPPLE_BAND_WIDTH);
      maxInfluence = Math.max(maxInfluence, ringShape * (1 - progress));
    }
  }
  return maxInfluence;
}

/**
 * Full-page architectural Binary Search coordinate dot-matrix canvas background.
 * Uses a viewport-locked fixed high-DPI canvas with scroll-synced dot coordinates
 * so it covers the entire Landing Page length cleanly with minimal GPU memory.
 */
export function InteractiveBinaryGrid() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    );

    let width = 0;
    let height = 0;
    let dpr = 1;
    let isVisible = true;
    let rafId: number | null = null;

    // Smoothed pointer & presence state in viewport coordinates
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let smoothedX = 0;
    let smoothedY = 0;
    let pointerActive = false;
    let pointerPresence = 0;
    let lastMouseMoveAt = 0;

    let activeRipples: RippleWave[] = [];

    function resizeCanvas() {
      if (!container || !canvas || !ctx) return;
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (smoothedX === 0 && smoothedY === 0) {
        smoothedX = width * 0.56;
        smoothedY = height * 0.42;
        pointerTargetX = smoothedX;
        pointerTargetY = smoothedY;
      }
    }

    function drawStaticGrid() {
      if (!ctx || width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / GRID_STEP) + 1;
      const rows = Math.ceil(height / GRID_STEP) + 1;

      for (let r = 0; r < rows; r++) {
        const y = r * GRID_STEP;
        for (let c = 0; c < cols; c++) {
          drawGridVertex(ctx, {
            x: c * GRID_STEP,
            y,
            isMajor: c % 4 === 0 && r % 4 === 0,
            rgba: 'rgba(203, 213, 225, 0.45)',
            arm: 3,
            radius: 1.2,
          });
        }
      }
    }

    function drawFrame(nowMs: number) {
      if (!ctx || width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

      // Update smoothed cursor interpolation (lerp 0.12)
      smoothedX += (pointerTargetX - smoothedX) * CURSOR_LERP;
      smoothedY += (pointerTargetY - smoothedY) * CURSOR_LERP;

      const isIdleTimeout = pointerActive && nowMs - lastMouseMoveAt > 4500;
      const targetPresence = pointerActive && !isIdleTimeout ? 1 : 0;
      pointerPresence += (targetPresence - pointerPresence) * 0.08;

      const ambX =
        width * 0.52 + Math.sin(nowMs * 0.00038) * Math.min(200, width * 0.24);
      const ambY =
        height * 0.46 + Math.cos(nowMs * 0.00029) * Math.min(110, height * 0.22);
      const ambientWeight = 1 - pointerPresence * 0.7;

      activeRipples = activeRipples.filter(
        (ripple) => nowMs - ripple.startTime <= RIPPLE_DURATION_MS,
      );

      // Sync dot rows with scroll so the pattern tracks naturally down the Landing Page
      const scrollY = window.scrollY || 0;
      const startRowIndex = Math.floor(scrollY / GRID_STEP);
      const offsetY = -(scrollY % GRID_STEP);

      const cols = Math.ceil(width / GRID_STEP) + 1;
      const rows = Math.ceil(height / GRID_STEP) + 2;

      for (let r = 0; r < rows; r++) {
        const docRow = startRowIndex + r;
        const baseY = r * GRID_STEP + offsetY;

        for (let c = 0; c < cols; c++) {
          const baseX = c * GRID_STEP;
          const isMajor = c % 4 === 0 && ((docRow % 4) + 4) % 4 === 0;

          const cursor = computeCursorInfluence(
            baseX,
            baseY,
            smoothedX,
            smoothedY,
            pointerPresence,
          );

          let ambientInfluence = 0;
          if (ambientWeight > 0.05) {
            const adist = Math.hypot(baseX - ambX, baseY - ambY);
            if (adist < AMBIENT_RADIUS) {
              ambientInfluence =
                smoothstep(1 - adist / AMBIENT_RADIUS) * ambientWeight * 0.42;
            }
          }

          const rippleInfluence =
            activeRipples.length > 0
              ? computeRippleInfluence(baseX, baseY, nowMs, activeRipples)
              : 0;

          const accent = clamp(
            Math.max(cursor.influence, rippleInfluence * 0.95, ambientInfluence),
            0,
            1,
          );

          const red = Math.round(203 + (72 - 203) * accent);
          const green = Math.round(213 + (148 - 213) * accent);
          const blue = Math.round(225 + (32 - 225) * accent);
          const alpha = clamp(
            0.42 + cursor.influence * 0.13 + rippleInfluence * 0.12,
            0.35,
            0.55,
          );

          drawGridVertex(ctx, {
            x: baseX + cursor.nudgeX,
            y: baseY + cursor.nudgeY,
            isMajor,
            rgba: `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`,
            arm: 3.1 + cursor.influence * 1.1 + rippleInfluence * 0.9,
            radius:
              1.2 +
              cursor.influence * 1.6 +
              rippleInfluence * 1.0 +
              ambientInfluence * 0.45,
          });
        }
      }
    }

    function stopLoop() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function tick(nowMs: number) {
      if (!isVisible || reducedMotionQuery.matches) {
        rafId = null;
        return;
      }
      drawFrame(nowMs);
      rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (reducedMotionQuery.matches) {
        stopLoop();
        drawStaticGrid();
        return;
      }
      if (rafId === null && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function handleMouseMove(event: MouseEvent) {
      pointerTargetX = event.clientX;
      pointerTargetY = event.clientY;
      pointerActive = true;
      lastMouseMoveAt = performance.now();
    }

    function handleDocumentMouseLeave() {
      pointerActive = false;
    }

    function handleClick(event: MouseEvent) {
      if (reducedMotionQuery.matches) return;
      activeRipples = [
        ...activeRipples.slice(-2),
        { x: event.clientX, y: event.clientY, startTime: performance.now() },
      ];
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    }

    function handleMotionChange() {
      if (reducedMotionQuery.matches) {
        stopLoop();
        drawStaticGrid();
      } else {
        startLoop();
      }
    }

    resizeCanvas();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            resizeCanvas();
            if (reducedMotionQuery.matches) {
              drawStaticGrid();
            }
          })
        : null;
    resizeObserver?.observe(container);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              isVisible = Boolean(entry?.isIntersecting);
              if (isVisible) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.01 },
          )
        : null;
    intersectionObserver?.observe(container);

    const handleWindowResize = () => {
      resizeCanvas();
      if (reducedMotionQuery.matches) {
        drawStaticGrid();
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleDocumentMouseLeave, {
      passive: true,
    });
    window.addEventListener('click', handleClick, { passive: true });
    window.addEventListener('resize', handleWindowResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionQuery.addEventListener('change', handleMotionChange);

    startLoop();

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleDocumentMouseLeave);
      window.removeEventListener('click', handleClick);
      window.removeEventListener('resize', handleWindowResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{
        maskImage:
          'linear-gradient(to right, transparent 0%, #000 5%, #000 95%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to right, transparent 0%, #000 5%, #000 95%, transparent 100%)',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block h-full w-full"
      />
    </div>
  );
}
