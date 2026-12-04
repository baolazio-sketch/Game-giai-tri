import { FIXED_DT, MAX_FRAME_DT } from '../config.js';

export function createGameLoop({
  fixedDt = FIXED_DT,
  maxFrameDt = MAX_FRAME_DT,
  onFixedStep,
  onRender
}) {
  let rafId = 0;
  let running = false;
  let paused = false;
  let lastTs = 0;
  let accumulator = 0;

  function frame(ts) {
    if (!running) return;
    const rawDt = Math.max(0, (ts - lastTs) / 1000);
    lastTs = ts;

    const clampedDt = Math.min(maxFrameDt, rawDt);

    if (!paused) {
      accumulator += clampedDt;
      while (accumulator >= fixedDt) {
        onFixedStep(fixedDt);
        accumulator -= fixedDt;
      }
    }

    const alpha = paused ? 0 : accumulator / fixedDt;
    onRender(alpha, clampedDt);
    rafId = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (running) return;
      running = true;
      accumulator = 0;
      lastTs = performance.now();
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
    },
    isPaused() {
      return paused;
    },
    resetTiming() {
      accumulator = 0;
      lastTs = performance.now();
    }
  };
}
