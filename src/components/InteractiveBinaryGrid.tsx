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

const COLOR_LUT_STEPS = 16;
const BASE_SLATE_RGBA = 'rgba(203, 213, 225, 0.43)';
const ACTIVE_COLOR_LUT: readonly string[] = Array.from(
  { length: COLOR_LUT_STEPS + 1 },
  (_, idx) => {
    const t = idx / COLOR_LUT_STEPS;
    const red = Math.round(203 + (72 - 203) * t);
    const green = Math.round(213 + (148 - 213) * t);
    const blue = Math.round(225 + (32 - 225) * t);
    const alpha = clamp(0.42 + t * 0.13, 0.35, 0.55);
    return `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`;
  },
);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function drawHighlightedVertex(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isMajor: boolean,
  rgba: string,
  size: number,
): void {
  if (isMajor) {
    ctx.strokeStyle = rgba;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
    return;
  }

  ctx.fillStyle = rgba;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fill();
}

function computeRippleInfluence(
  baseX: number,
  baseY: number,
  nowMs: number,
  ripples: readonly RippleWave[],
): number {
  let maxInfluence = 0;
  for (let i = 0; i < ripples.length; i++) {
    const ripple = ripples[i]!;
    const dx = baseX - ripple.x;
    const dy = baseY - ripple.y;
    const progress = clamp((nowMs - ripple.startTime) / RIPPLE_DURATION_MS, 0, 1);
    const waveRadius = progress * RIPPLE_MAX_RADIUS;
    const bound = waveRadius + RIPPLE_BAND_WIDTH;
    if (Math.abs(dx) > bound || Math.abs(dy) > bound) continue;

    const distToRing = Math.abs(Math.hypot(dx, dy) - waveRadius);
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

    // Reusable per-frame highlight buffers to eliminate 60fps GC allocations
    const actX: number[] = [];
    const actY: number[] = [];
    const actMajor: boolean[] = [];
    const actSize: number[] = [];
    const actColorIdx: number[] = [];
    const majorIdleX: number[] = [];
    const majorIdleY: number[] = [];

    function drawStaticGrid() {
      if (!ctx || width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / GRID_STEP) + 1;
      const rows = Math.ceil(height / GRID_STEP) + 1;

      ctx.fillStyle = BASE_SLATE_RGBA;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        const y = r * GRID_STEP;
        for (let c = 0; c < cols; c++) {
          if (c % 4 === 0 && r % 4 === 0) continue;
          const x = c * GRID_STEP;
          ctx.moveTo(x + 1.2, y);
          ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      ctx.strokeStyle = BASE_SLATE_RGBA;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let r = 0; r < rows; r += 4) {
        const y = r * GRID_STEP;
        for (let c = 0; c < cols; c += 4) {
          const x = c * GRID_STEP;
          ctx.moveTo(x - 3.1, y);
          ctx.lineTo(x + 3.1, y);
          ctx.moveTo(x, y - 3.1);
          ctx.lineTo(x, y + 3.1);
        }
      }
      ctx.stroke();
    }

    function drawFrame(nowMs: number) {
      if (!ctx || width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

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

      if (activeRipples.length > 0) {
        activeRipples = activeRipples.filter(
          (ripple) => nowMs - ripple.startTime <= RIPPLE_DURATION_MS,
        );
      }
      const hasRipples = activeRipples.length > 0;
      const cursorActive = pointerPresence > 0.01;
      const ambientActive = ambientWeight > 0.05;

      const scrollY = window.scrollY || 0;
      const startRowIndex = Math.floor(scrollY / GRID_STEP);
      const offsetY = -(scrollY % GRID_STEP);

      const cols = Math.ceil(width / GRID_STEP) + 1;
      const rows = Math.ceil(height / GRID_STEP) + 2;

      actX.length = 0;
      actY.length = 0;
      actMajor.length = 0;
      actSize.length = 0;
      actColorIdx.length = 0;
      majorIdleX.length = 0;
      majorIdleY.length = 0;

      // Pass 1: Batch ALL unhighlighted dots into 1 fill + collect highlighted vertices cleanly
      ctx.fillStyle = BASE_SLATE_RGBA;
      ctx.beginPath();

      for (let r = 0; r < rows; r++) {
        const docRow = startRowIndex + r;
        const baseY = r * GRID_STEP + offsetY;
        const isMajorRow = ((docRow % 4) + 4) % 4 === 0;

        for (let c = 0; c < cols; c++) {
          const baseX = c * GRID_STEP;
          const isMajor = isMajorRow && c % 4 === 0;

          let cursorInf = 0;
          let nudgeX = 0;
          let nudgeY = 0;
          if (cursorActive) {
            const dx = baseX - smoothedX;
            const dy = baseY - smoothedY;
            if (Math.abs(dx) < PROXIMITY_RADIUS && Math.abs(dy) < PROXIMITY_RADIUS) {
              const distSq = dx * dx + dy * dy;
              if (distSq < PROXIMITY_RADIUS * PROXIMITY_RADIUS) {
                const dist = Math.sqrt(distSq);
                cursorInf = smoothstep(1 - dist / PROXIMITY_RADIUS) * pointerPresence;
                if (dist > 0.5) {
                  const push = cursorInf * 2.6;
                  nudgeX = (dx / dist) * push;
                  nudgeY = (dy / dist) * push;
                }
              }
            }
          }

          let ambientInf = 0;
          if (ambientActive) {
            const adx = baseX - ambX;
            const ady = baseY - ambY;
            if (Math.abs(adx) < AMBIENT_RADIUS && Math.abs(ady) < AMBIENT_RADIUS) {
              const adistSq = adx * adx + ady * ady;
              if (adistSq < AMBIENT_RADIUS * AMBIENT_RADIUS) {
                ambientInf =
                  smoothstep(1 - Math.sqrt(adistSq) / AMBIENT_RADIUS) *
                  ambientWeight *
                  0.42;
              }
            }
          }

          const rippleInf = hasRipples
            ? computeRippleInfluence(baseX, baseY, nowMs, activeRipples)
            : 0;

          const accent = clamp(
            Math.max(cursorInf, rippleInf * 0.95, ambientInf),
            0,
            1,
          );

          if (accent < 0.03) {
            if (isMajor) {
              majorIdleX.push(baseX);
              majorIdleY.push(baseY);
            } else {
              ctx.moveTo(baseX + 1.2, baseY);
              ctx.arc(baseX, baseY, 1.2, 0, Math.PI * 2);
            }
          } else {
            actX.push(baseX + nudgeX);
            actY.push(baseY + nudgeY);
            actMajor.push(isMajor);
            actSize.push(
              isMajor
                ? 3.1 + cursorInf * 1.1 + rippleInf * 0.9
                : 1.2 + cursorInf * 1.6 + rippleInf * 1.0 + ambientInf * 0.45,
            );
            actColorIdx.push(Math.round(accent * COLOR_LUT_STEPS));
          }
        }
      }
      ctx.fill();

      // Pass 2: Batch ALL unhighlighted major crosses into 1 stroke
      if (majorIdleX.length > 0) {
        ctx.strokeStyle = BASE_SLATE_RGBA;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < majorIdleX.length; i++) {
          const x = majorIdleX[i]!;
          const y = majorIdleY[i]!;
          ctx.moveTo(x - 3.1, y);
          ctx.lineTo(x + 3.1, y);
          ctx.moveTo(x, y - 3.1);
          ctx.lineTo(x, y + 3.1);
        }
        ctx.stroke();
      }

      // Pass 3: Render active highlighted vertices using pre-cached LUT strings (0 string allocs)
      for (let i = 0; i < actX.length; i++) {
        drawHighlightedVertex(
          ctx,
          actX[i]!,
          actY[i]!,
          actMajor[i]!,
          ACTIVE_COLOR_LUT[actColorIdx[i]!]!,
          actSize[i]!,
        );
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
