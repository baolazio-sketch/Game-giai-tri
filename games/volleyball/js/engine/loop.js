import { FIXED_DT, MAX_FRAME_DT } from '../config.js';

export function createGameLoop({
  fixedDt = FIXED_DT,
  maxFrameDt = MAX_FRAME_DT,
  idleFps = 15,
  onFixedStep,
  onRender,
  onFrameTiming
}) {
  let rafId = 0;
  let running = false;
  let paused = false;
  let lastTs = 0;
  let lastRenderTs = 0;
  let accumulator = 0;
  let dirtyRender = true;
  const idleIntervalMs = 1000 / Math.max(1, idleFps);

  function frame(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);

    // Skip all simulation & GPU work while tab is hidden (P6)
    if (typeof document !== 'undefined' && document.hidden) {
      lastTs = ts;
      return;
    }

    const rawDt = Math.max(0, (ts - lastTs) / 1000);
    lastTs = ts;

    const clampedDt = Math.min(maxFrameDt, rawDt);

    if (!paused) {
      if (onFrameTiming && rawDt > 0 && rawDt < 0.4) {
        onFrameTiming(rawDt);
      }
      accumulator += clampedDt;
      while (accumulator >= fixedDt) {
        onFixedStep(fixedDt);
        accumulator -= fixedDt;
      }
      const alpha = accumulator / fixedDt;
      onRender(alpha, clampedDt);
      lastRenderTs = ts;
      dirtyRender = false;
    } else if (dirtyRender || ts - lastRenderTs >= idleIntervalMs) {
      // Menu / Pause / Game-Over: throttle GPU redraws to ~15fps instead of 60fps
      onRender(0, Math.min(0.1, (ts - lastRenderTs) / 1000 || 0));
      lastRenderTs = ts;
      dirtyRender = false;
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      accumulator = 0;
      lastTs = performance.now();
      lastRenderTs = 0;
      dirtyRender = true;
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    setPaused(nextPaused) {
      const next = Boolean(nextPaused);
      if (paused === next) return;
      paused = next;
      accumulator = 0;
      lastTs = performance.now();
      dirtyRender = true;
    },
    isPaused() {
      return paused;
    },
    requestRender() {
      dirtyRender = true;
    },
    resetTiming() {
      accumulator = 0;
      lastTs = performance.now();
      dirtyRender = true;
    }
  };
}
