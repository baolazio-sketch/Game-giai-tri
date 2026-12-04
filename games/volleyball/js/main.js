import { FIXED_DT, MAX_FRAME_DT } from './config.js';
import { getArenaById } from './content/arenas.js';
import { createGameLoop } from './engine/loop.js';
import { createMatchController } from './engine/match.js';
import { createInputManager } from './engine/input.js';
import { createAudioManager } from './engine/audio.js';
import { loadSettings, saveSettings } from './engine/storage.js';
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

const initialSettings = loadSettings();
const match = createMatchController();
match.setLoadout(initialSettings);

const input = createInputManager({ touchRoot: touchControlsEl });
input.applyTouchLayout({
  handedness: initialSettings.touchHandedness,
  scale: initialSettings.touchScale,
  opacity: initialSettings.touchOpacity
});

const audio = createAudioManager(initialSettings);
sceneRenderer.setGraphicsQuality(initialSettings.graphicsQuality);
sceneRenderer.setBgEffectsEnabled(initialSettings.bgEffectsEnabled);
sceneRenderer.sync(match.state, 0);

let loop = null;

function syncPauseAndInputLock() {
  const locked = match.state.phase === 'menu' || match.state.paused || match.state.phase === 'match_over';
  input.setLocked(locked);
  if (loop) loop.setPaused(match.state.paused || match.state.phase === 'menu');
  audio.setBgmPaused(match.state.paused);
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

const ui = createUiController(initialSettings, {
  onStart(cfg) {
    audio.unlock();
    saveSettings({
      mode: cfg.mode,
      difficulty: cfg.difficulty,
      winScore: cfg.winScore,
      leftCharId: cfg.leftCharId,
      rightCharId: cfg.rightCharId,
      arenaId: cfg.arenaId,
      ballId: cfg.ballId
    });
    sceneRenderer.clearVfx();
    match.startMatch(cfg);
    audio.setTheme(getArenaById(cfg.arenaId).bgmTheme);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onLoadoutPreview(cfg) {
    saveSettings({
      difficulty: cfg.difficulty,
      leftCharId: cfg.leftCharId,
      rightCharId: cfg.rightCharId,
      arenaId: cfg.arenaId,
      ballId: cfg.ballId
    });
    match.setLoadout(cfg);
  },
  onSettingsChange(cfg) {
    const saved = saveSettings(cfg);
    audio.setBgmEnabled(saved.bgmEnabled);
    audio.setBgmVolume(saved.bgmVolume);
    audio.setSfxEnabled(saved.sfxEnabled);
    audio.setSfxVolume(saved.sfxVolume);
    input.applyTouchLayout({
      handedness: saved.touchHandedness,
      scale: saved.touchScale,
      opacity: saved.touchOpacity
    });
    sceneRenderer.setGraphicsQuality(saved.graphicsQuality);
    sceneRenderer.setBgEffectsEnabled(saved.bgEffectsEnabled);
  },
  onTogglePause(forceState) {
    if (match.state.phase === 'menu' || match.state.phase === 'match_over') return;
    const nextPaused = typeof forceState === 'boolean' ? forceState : !match.state.paused;
    match.setPaused(nextPaused);
    if (!nextPaused) ui.closeSettings();
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onRestart() {
    audio.unlock();
    ui.closeSettings();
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
  onFillPracticeCombo() {
    audio.unlock();
    match.fillPracticeCombo('left');
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onOpenMenu() {
    ui.closeSettings();
    sceneRenderer.clearVfx();
    match.returnToMenu();
    audio.setTheme('menu');
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
  }
});

let hudSyncAcc = 0;

loop = createGameLoop({
  fixedDt: FIXED_DT,
  maxFrameDt: MAX_FRAME_DT,
  onFixedStep(dt) {
    const { p1, p2 } = input.readInputs(match.state.mode);
    const { events } = match.step(dt, p1, p2);
    hudSyncAcc += dt;
    if (events.length > 0) {
      sceneRenderer.handleEvents(events);
      audio.handleEvents(events);
      if (match.state.phase === 'match_over') {
        syncPauseAndInputLock();
      }
      ui.updateFromMatch(match.state);
      hudSyncAcc = 0;
    } else if (hudSyncAcc >= 0.1) {
      hudSyncAcc = 0;
      ui.updateFromMatch(match.state);
    }
  },
  onRender(_alpha, renderDt) {
    sceneRenderer.sync(match.state, renderDt);
    sceneRenderer.render();
  }
});

function onKeyDownGlobal(e) {
  if (ui.isSettingsOpen()) {
    if ((e.code === 'Escape' || e.key === 'Escape') && !e.repeat) {
      e.preventDefault();
      ui.closeSettings();
    }
    return;
  }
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
  ui.updateFromMatch(match.state);
}

function onVisibilityChange() {
  if (document.hidden) {
    input.clearAll();
    // Auto-pause active match so tab-switching never triggers unfair AFK forfeit
    if (match.state.phase !== 'menu' && match.state.phase !== 'match_over' && !match.state.paused) {
      match.setPaused(true);
      syncPauseAndInputLock();
      ui.updateFromMatch(match.state);
    }
  }
  loop.resetTiming();
}

document.addEventListener('keydown', onKeyDownGlobal, true);
window.addEventListener('resize', onResize);
document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', () => {
  loop.stop();
  input.dispose();
  audio.dispose();
  sceneRenderer.dispose();
});

onResize();
syncPauseAndInputLock();
ui.updateFromMatch(match.state);
loop.start();
