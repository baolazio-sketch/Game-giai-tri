import { FIXED_DT, MAX_FRAME_DT } from './config.js';
import { createGameLoop } from './engine/loop.js';
import { createMatchController } from './engine/match.js';
import { createInputManager } from './engine/input.js';
import { createAudioManager } from './engine/audio.js';
import { createSceneRenderer } from './render/renderer.js';
import { createUiController } from './render/ui.js';

const canvas = document.getElementById('gl');
const popupsEl = document.getElementById('popups');
const touchControlsEl = document.getElementById('touch-controls');
const noglEl = document.getElementById('nogl');

let sceneRenderer = null;
try {
  sceneRenderer = createSceneRenderer(canvas, popupsEl);
} catch (err) {
  console.error(err);
  if (noglEl) noglEl.style.display = 'flex';
  throw err;
}

const match = createMatchController();
const input = createInputManager({ touchRoot: touchControlsEl });
const audio = createAudioManager();

let loop = null;

function syncPauseAndInputLock() {
  const locked = match.state.phase === 'menu' || match.state.paused || match.state.phase === 'match_over';
  input.setLocked(locked);
  if (loop) loop.setPaused(match.state.paused || match.state.phase === 'menu');
}

function syncFocusForState() {
  if (match.state.phase === 'menu' || match.state.phase === 'match_over') return;
  if (match.state.paused) {
    const resumeBtn = document.getElementById('btn-resume');
    if (resumeBtn) resumeBtn.focus({ preventScroll: true });
  } else if (canvas) {
    canvas.focus({ preventScroll: true });
  }
}

const ui = createUiController({
  onStart({ mode, winScore }) {
    audio.unlock();
    sceneRenderer.clearVfx();
    match.startMatch({ mode, winScore });
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onTogglePause(forceState) {
    if (match.state.phase === 'menu' || match.state.phase === 'match_over') return;
    const nextPaused = typeof forceState === 'boolean' ? forceState : !match.state.paused;
    match.setPaused(nextPaused);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onRestart() {
    audio.unlock();
    sceneRenderer.clearVfx();
    match.restartMatch();
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onResetPracticeBall() {
    sceneRenderer.clearVfx();
    match.resetPracticeBall();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onOpenMenu() {
    sceneRenderer.clearVfx();
    match.returnToMenu();
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
  },
  onToggleMute() {
    const next = !audio.isMuted();
    audio.setMuted(next);
    return next;
  }
});

loop = createGameLoop({
  fixedDt: FIXED_DT,
  maxFrameDt: MAX_FRAME_DT,
  onFixedStep(dt) {
    const { p1, p2 } = input.readInputs(match.state.mode);
    const { events } = match.step(dt, p1, p2);
    if (events.length > 0) {
      sceneRenderer.handleEvents(events);
      audio.handleEvents(events);
      ui.updateFromMatch(match.state);
      if (match.state.phase === 'match_over') {
        syncPauseAndInputLock();
      }
    }
  },
  onRender(_alpha, renderDt) {
    sceneRenderer.sync(match.state, renderDt);
    sceneRenderer.render();
  }
});

function onKeyDownGlobal(e) {
  const isPauseKey = (e.code === 'Escape' || e.key === 'Escape' || e.code === 'KeyP') && !e.repeat;
  if (isPauseKey && match.state.phase !== 'menu' && match.state.phase !== 'match_over') {
    e.preventDefault();
    match.setPaused(!match.state.paused);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  }
}

function onResize() {
  sceneRenderer.resize();
}

function onVisibilityChange() {
  if (document.hidden) {
    input.clearAll();
  }
  loop.resetTiming();
}

document.addEventListener('keydown', onKeyDownGlobal, true);
window.addEventListener('resize', onResize);
document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', () => {
  loop.stop();
  input.dispose();
  sceneRenderer.dispose();
});

onResize();
syncPauseAndInputLock();
ui.updateFromMatch(match.state);
loop.start();
