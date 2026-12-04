import { FIXED_DT, MAX_FRAME_DT } from './config.js';
import { ARENAS, getArenaById } from './content/arenas.js';
import { createGameLoop } from './engine/loop.js';
import { createMatchController } from './engine/match.js';
import { createInputManager } from './engine/input.js';
import { createAudioManager } from './engine/audio.js';
import { createOnlineManager } from './engine/online.js';
import { loadSettings, saveSettings } from './engine/storage.js';
import { createSceneRenderer } from './render/renderer.js';
import { createUiController } from './render/ui.js';

function resolveConcreteArenaId(arenaId, avoidId = '') {
  if (arenaId && arenaId !== 'random') {
    return getArenaById(arenaId).id;
  }
  const pool = ARENAS.filter((a) => a.id !== avoidId);
  const src = pool.length > 0 ? pool : ARENAS;
  return src[Math.floor(Math.random() * src.length)].id;
}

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
match.setLoadout({
  ...initialSettings,
  arenaId: resolveConcreteArenaId(initialSettings.arenaId)
});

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
let ui = null;
let guestLatestInput = { left: false, right: false, up: false, down: false, action: false, combo: false };
let netSendAcc = 0;
let pendingNetEvents = [];

function buildSnapshot(s) {
  const snap = {
    mode: s.mode,
    winScore: s.winScore,
    rallyRule: s.rallyRule,
    continuousDuration: s.continuousDuration,
    leftCharId: s.leftCharId,
    left2CharId: s.left2CharId,
    rightCharId: s.rightCharId,
    right2CharId: s.right2CharId,
    arenaId: s.arenaId,
    ballId: s.ballId,
    phase: s.phase,
    paused: s.paused,
    matchTime: s.matchTime,
    scores: { left: s.scores.left, right: s.scores.right },
    rallyCount: s.rallyCount,
    bestRally: s.bestRally,
    lastPointWinner: s.lastPointWinner,
    serveSide: s.serveSide,
    winner: s.winner,
    winReason: s.winReason,
    comboEnergy: {
      left: s.comboEnergy.left,
      left2: s.comboEnergy.left2 || 0,
      right: s.comboEnergy.right,
      right2: s.comboEnergy.right2 || 0
    },
    comboCharged: {
      left: s.comboCharged.left,
      left2: s.comboCharged.left2 || 0,
      right: s.comboCharged.right,
      right2: s.comboCharged.right2 || 0
    },
    afk: {
      left: { timer: s.afk.left.timer, warned: s.afk.left.warned },
      left2: s.afk.left2 ? { timer: s.afk.left2.timer, warned: s.afk.left2.warned } : { timer: 0, warned: false },
      right: { timer: s.afk.right.timer, warned: s.afk.right.warned }
    },
    phys: {
      p1: { x: s.phys.p1.x, y: s.phys.p1.y, vx: s.phys.p1.vx, vy: s.phys.p1.vy, onGround: s.phys.p1.onGround, diveTimer: s.phys.p1.diveTimer, diveDir: s.phys.p1.diveDir },
      p2: { x: s.phys.p2.x, y: s.phys.p2.y, vx: s.phys.p2.vx, vy: s.phys.p2.vy, onGround: s.phys.p2.onGround, diveTimer: s.phys.p2.diveTimer, diveDir: s.phys.p2.diveDir },
      ball: { x: s.phys.ball.x, y: s.phys.ball.y, vx: s.phys.ball.vx, vy: s.phys.ball.vy, rot: s.phys.ball.rot, isStrike: s.phys.ball.isStrike, comboFx: s.phys.ball.comboFx }
    }
  };
  if (s.mode === 'p2p2v2' && s.phys.p1b && s.phys.p2b) {
    snap.phys.p1b = { x: s.phys.p1b.x, y: s.phys.p1b.y, vx: s.phys.p1b.vx, vy: s.phys.p1b.vy, onGround: s.phys.p1b.onGround, diveTimer: s.phys.p1b.diveTimer, diveDir: s.phys.p1b.diveDir };
    snap.phys.p2b = { x: s.phys.p2b.x, y: s.phys.p2b.y, vx: s.phys.p2b.vx, vy: s.phys.p2b.vy, onGround: s.phys.p2b.onGround, diveTimer: s.phys.p2b.diveTimer, diveDir: s.phys.p2b.diveDir };
  }
  return snap;
}

function applyRemoteSnapshot(snap, events) {
  const s = match.state;
  s.mode = snap.mode;
  s.winScore = snap.winScore;
  if (snap.rallyRule) s.rallyRule = snap.rallyRule;
  if (typeof snap.continuousDuration === 'number') s.continuousDuration = snap.continuousDuration;
  s.leftCharId = snap.leftCharId;
  if (snap.left2CharId) s.left2CharId = snap.left2CharId;
  s.rightCharId = snap.rightCharId;
  if (snap.right2CharId) s.right2CharId = snap.right2CharId;
  s.arenaId = snap.arenaId;
  s.ballId = snap.ballId;
  s.phase = snap.phase;
  s.paused = snap.paused;
  if (typeof snap.matchTime === 'number') s.matchTime = snap.matchTime;
  s.scores.left = snap.scores.left;
  s.scores.right = snap.scores.right;
  s.rallyCount = snap.rallyCount;
  s.bestRally = snap.bestRally;
  s.lastPointWinner = snap.lastPointWinner;
  s.serveSide = snap.serveSide;
  s.winner = snap.winner;
  s.winReason = snap.winReason;
  s.comboEnergy.left = snap.comboEnergy.left;
  s.comboEnergy.left2 = snap.comboEnergy.left2 || 0;
  s.comboEnergy.right = snap.comboEnergy.right;
  s.comboEnergy.right2 = snap.comboEnergy.right2 || 0;
  s.comboCharged.left = snap.comboCharged.left;
  s.comboCharged.left2 = snap.comboCharged.left2 || 0;
  s.comboCharged.right = snap.comboCharged.right;
  s.comboCharged.right2 = snap.comboCharged.right2 || 0;
  s.afk.left.timer = snap.afk.left.timer;
  s.afk.left.warned = snap.afk.left.warned;
  if (snap.afk.left2 && s.afk.left2) {
    s.afk.left2.timer = snap.afk.left2.timer;
    s.afk.left2.warned = snap.afk.left2.warned;
  }
  s.afk.right.timer = snap.afk.right.timer;
  s.afk.right.warned = snap.afk.right.warned;

  Object.assign(s.phys.p1, snap.phys.p1);
  Object.assign(s.phys.p2, snap.phys.p2);
  if (snap.phys.p1b && s.phys.p1b) Object.assign(s.phys.p1b, snap.phys.p1b);
  if (snap.phys.p2b && s.phys.p2b) Object.assign(s.phys.p2b, snap.phys.p2b);
  Object.assign(s.phys.ball, snap.phys.ball);

  if (events && events.length > 0) {
    sceneRenderer.handleEvents(events);
    audio.handleEvents(events);
  }
  if (s.phase === 'match_over') {
    syncPauseAndInputLock();
  }
  ui.updateFromMatch(s);
}

const online = createOnlineManager({
  onStatus(text, meta) {
    if (ui) ui.setP2pStatus(text, meta);
  },
  onGuestLoadout(charId) {
    const is2v2 = ui && ui.getCurrentSettings().mode === 'p2p2v2';
    const patch = is2v2 ? { left2CharId: charId } : { rightCharId: charId };
    match.setLoadout(patch);
    if (ui) ui.syncGuestLoadout(patch);
  },
  onGuestInput(inp) {
    if (inp && typeof inp === 'object') {
      guestLatestInput = inp;
    }
  },
  onHostWelcome(loadout) {
    if (loadout) {
      match.setLoadout(loadout);
      if (ui) ui.syncGuestLoadout(loadout);
    }
  },
  onMatchStart(loadout) {
    audio.unlock();
    sceneRenderer.clearVfx();
    match.startMatch({ ...loadout, mode: loadout?.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p' });
    audio.setTheme(getArenaById(loadout.arenaId).bgmTheme);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onSnapshot(snap, events) {
    applyRemoteSnapshot(snap, events);
  },
  onDisconnect() {
    if ((match.state.mode === 'p2p' || match.state.mode === 'p2p2v2') && match.state.phase !== 'menu') {
      sceneRenderer.clearVfx();
      match.returnToMenu();
      audio.setTheme('menu');
      syncPauseAndInputLock();
      ui.updateFromMatch(match.state);
    }
  }
});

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

ui = createUiController(initialSettings, {
  onStart(cfg) {
    audio.unlock();
    saveSettings({
      mode: cfg.mode,
      difficulty: cfg.difficulty,
      winScore: cfg.winScore,
      rallyRule: cfg.rallyRule,
      leftCharId: cfg.leftCharId,
      left2CharId: cfg.left2CharId,
      rightCharId: cfg.rightCharId,
      right2CharId: cfg.right2CharId,
      arenaId: cfg.arenaId,
      ballId: cfg.ballId
    });
    sceneRenderer.clearVfx();
    guestLatestInput = { left: false, right: false, up: false, down: false, action: false, combo: false };
    pendingNetEvents = [];
    const concreteArenaId = resolveConcreteArenaId(cfg.arenaId, match.state.arenaId);
    match.startMatch({ ...cfg, arenaId: concreteArenaId });
    audio.setTheme(getArenaById(concreteArenaId).bgmTheme);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();

    if ((cfg.mode === 'p2p' || cfg.mode === 'p2p2v2') && online.getState().role === 'host') {
      online.sendMatchStart({
        mode: cfg.mode,
        difficulty: cfg.difficulty,
        winScore: cfg.winScore,
        rallyRule: cfg.rallyRule,
        leftCharId: cfg.leftCharId,
        left2CharId: cfg.left2CharId,
        rightCharId: cfg.rightCharId,
        right2CharId: cfg.right2CharId,
        arenaId: concreteArenaId,
        ballId: cfg.ballId
      });
    }
  },
  onLoadoutPreview(cfg) {
    saveSettings({
      difficulty: cfg.difficulty,
      rallyRule: cfg.rallyRule,
      leftCharId: cfg.leftCharId,
      left2CharId: cfg.left2CharId,
      rightCharId: cfg.rightCharId,
      right2CharId: cfg.right2CharId,
      arenaId: cfg.arenaId,
      ballId: cfg.ballId
    });
    const concreteArenaId = resolveConcreteArenaId(cfg.arenaId, cfg.arenaId === 'random' ? match.state.arenaId : '');
    match.setLoadout({ ...cfg, arenaId: concreteArenaId });
    const net = online.getState();
    if (net.connected && net.role === 'guest') {
      online.sendGuestChar(cfg.mode === 'p2p2v2' ? cfg.left2CharId : cfg.rightCharId);
    } else if (net.connected && net.role === 'host') {
      online.sendHostLoadout({
        mode: cfg.mode,
        difficulty: cfg.difficulty,
        winScore: cfg.winScore,
        rallyRule: cfg.rallyRule,
        leftCharId: cfg.leftCharId,
        left2CharId: cfg.left2CharId,
        rightCharId: cfg.rightCharId,
        right2CharId: cfg.right2CharId,
        arenaId: concreteArenaId,
        ballId: cfg.ballId
      });
    }
  },
  onP2pCreate(cfg) {
    online.createRoom({
      mode: cfg.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p',
      difficulty: cfg.difficulty,
      winScore: cfg.winScore,
      rallyRule: cfg.rallyRule,
      leftCharId: cfg.leftCharId,
      left2CharId: cfg.left2CharId,
      rightCharId: cfg.rightCharId,
      right2CharId: cfg.right2CharId,
      arenaId: resolveConcreteArenaId(cfg.arenaId),
      ballId: cfg.ballId
    });
  },
  async onP2pCopy() {
    const url = online.getInviteUrl();
    if (!url) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch (_) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_) {}
    }
    ui.setP2pStatus(
      copied
        ? `📋 Đã copy link mời! Gửi link này cho bạn bè vào phòng ${online.getState().roomCode}.`
        : `Link mời: ${url}`,
      {
        role: online.getState().role,
        isReady: online.getState().connected,
        roomCode: online.getState().roomCode
      }
    );
  },
  async onP2pCopyCode(inputVal) {
    const code = (online.getState().roomCode || String(inputVal || '')).trim().toUpperCase();
    if (!code) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch (_) {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_) {}
    }
    ui.setP2pStatus(
      copied
        ? `📋 Đã copy mã phòng ${code}! Gửi mã này cho bạn bè nhập vào.`
        : `Mã phòng của bạn: ${code}`,
      {
        role: online.getState().role,
        isReady: online.getState().connected,
        roomCode: online.getState().roomCode || code
      }
    );
  },
  onP2pJoin(code, guestCharId, mode) {
    online.joinRoom(code, guestCharId, mode, invitedBroker);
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
    if ((match.state.mode === 'p2p' || match.state.mode === 'p2p2v2') && online.getState().role === 'guest') return;
    audio.unlock();
    ui.closeSettings();
    sceneRenderer.clearVfx();
    if (ui.getCurrentSettings().arenaId === 'random') {
      const nextArena = resolveConcreteArenaId('random', match.state.arenaId);
      match.setLoadout({ arenaId: nextArena });
    }
    match.restartMatch();
    audio.setTheme(getArenaById(match.state.arenaId).bgmTheme);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
    if ((match.state.mode === 'p2p' || match.state.mode === 'p2p2v2') && online.getState().role === 'host') {
      online.sendMatchStart({
        mode: match.state.mode,
        difficulty: match.state.difficulty,
        winScore: match.state.winScore,
        rallyRule: match.state.rallyRule,
        leftCharId: match.state.leftCharId,
        left2CharId: match.state.left2CharId,
        rightCharId: match.state.rightCharId,
        right2CharId: match.state.right2CharId,
        arenaId: match.state.arenaId,
        ballId: match.state.ballId
      });
    }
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
  },
  onTouchToggle() {
    sceneRenderer.resize(false);
  }
});

const urlParams = new URLSearchParams(window.location.search);
const invitedRoom = urlParams.get('room');
const invitedMode = urlParams.get('mode') === 'p2p2v2' ? 'p2p2v2' : 'p2p';
const invitedBroker = urlParams.get('b');
if (invitedRoom) {
  const cleanRoom = invitedRoom.toUpperCase();
  ui.selectMode(invitedMode);
  ui.setP2pRoomCode(cleanRoom);
  const s = ui.getCurrentSettings();
  const guestChar = invitedMode === 'p2p2v2' ? s.left2CharId : s.rightCharId;
  online.joinRoom(cleanRoom, guestChar, invitedMode, invitedBroker);
}

let hudSyncAcc = 0;

loop = createGameLoop({
  fixedDt: FIXED_DT,
  maxFrameDt: MAX_FRAME_DT,
  onFixedStep(dt) {
    const net = online.getState();
    const isOnlineMatch = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';

    // P2P Guest sends local inputs & waits for authoritative Host snapshots
    if (isOnlineMatch && net.role === 'guest') {
      netSendAcc += dt;
      if (netSendAcc >= 1 / 45) {
        netSendAcc = 0;
        const { p1 } = input.readInputs('ai');
        online.sendGuestInput(p1);
      }
      return;
    }

    const { p1, p2 } = input.readInputs(match.state.mode);
    const effectiveP2 = (match.state.mode === 'p2p') ? guestLatestInput : p2;
    const effectiveP1b = (match.state.mode === 'p2p2v2') ? guestLatestInput : undefined;
    const { events } = match.step(dt, p1, effectiveP2, effectiveP1b);
    hudSyncAcc += dt;

    if (events.length > 0) {
      sceneRenderer.handleEvents(events);
      audio.handleEvents(events);
      if (isOnlineMatch && net.role === 'host') {
        pendingNetEvents.push(...events);
      }
      if (match.state.phase === 'match_over') {
        syncPauseAndInputLock();
      }
      ui.updateFromMatch(match.state);
      hudSyncAcc = 0;
    } else if (hudSyncAcc >= 0.1) {
      hudSyncAcc = 0;
      ui.updateFromMatch(match.state);
    }

    if (isOnlineMatch && net.role === 'host') {
      netSendAcc += dt;
      if (netSendAcc >= 1 / 36 || pendingNetEvents.length > 0) {
        netSendAcc = 0;
        online.sendSnapshot(buildSnapshot(match.state), pendingNetEvents);
        pendingNetEvents = [];
      }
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
  if (ui.isHowtoOpen()) {
    if ((e.code === 'Escape' || e.key === 'Escape') && !e.repeat) {
      e.preventDefault();
      ui.closeHowto();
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

const orientationTimers = new Set();

function syncOrientationAttr() {
  document.documentElement.dataset.orientation =
    window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
}

function onResize(immediate = false) {
  syncOrientationAttr();
  sceneRenderer.resize(immediate);
  ui.updateFromMatch(match.state);
}

function onOrientationChange() {
  input.clearAll();
  onResize(false);
  [120, 320].forEach((delay) => {
    const id = setTimeout(() => {
      orientationTimers.delete(id);
      onResize(false);
    }, delay);
    orientationTimers.add(id);
  });
}

function onVisibilityChange() {
  if (document.hidden) {
    input.clearAll();
    if (match.state.mode !== 'p2p' && match.state.phase !== 'menu' && match.state.phase !== 'match_over' && !match.state.paused) {
      match.setPaused(true);
      syncPauseAndInputLock();
      ui.updateFromMatch(match.state);
    }
  }
  loop.resetTiming();
}

const onViewportResize = () => onResize(false);
document.addEventListener('keydown', onKeyDownGlobal, true);
window.addEventListener('resize', onViewportResize);
window.addEventListener('orientationchange', onOrientationChange);
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', onViewportResize);
}
document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', () => {
  orientationTimers.forEach((id) => clearTimeout(id));
  orientationTimers.clear();
  window.removeEventListener('resize', onViewportResize);
  window.removeEventListener('orientationchange', onOrientationChange);
  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', onViewportResize);
  }
  loop.stop();
  online.cleanup();
  input.dispose();
  audio.dispose();
  sceneRenderer.dispose();
});

syncPauseAndInputLock();
ui.updateFromMatch(match.state);
onResize(true);
loop.start();
