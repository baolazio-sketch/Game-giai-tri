import {
  FIXED_DT,
  MAX_FRAME_DT,
  COMBO_MAX_ENERGY
} from './config.js';
import { ARENAS, getArenaById } from './content/arenas.js';
import { createGameLoop } from './engine/loop.js';
import { createMatchController } from './engine/match.js';
import { createInputManager } from './engine/input.js';
import { createAudioManager } from './engine/audio.js';
import { createOnlineManager } from './engine/online.js';
import { createInputSender, applyServerStateToMatch } from './engine/netSync.js';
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
const onlineInputSender = createInputSender();
let onlineInputKeepaliveAcc = 0;
let onlineHudAcc = 0;

function getLocalOnlinePlayer(s, role) {
  if (!s || !s.phys) return null;
  const is2v2 = s.mode === 'p2p2v2';
  if (role === 'guest') {
    return is2v2 ? s.phys.p1b : s.phys.p2;
  }
  return s.phys.p1;
}

// Ô hiển thị ping (độ trễ khứ hồi tới máy chủ)
const pingBadge = document.createElement('div');
pingBadge.style.cssText = 'position:fixed;left:50%;bottom:calc(4px + env(safe-area-inset-bottom));transform:translateX(-50%);' +
  'z-index:9999;padding:2px 8px;border-radius:10px;background:rgba(0,0,0,.6);font:600 12px system-ui,sans-serif;' +
  'pointer-events:none;white-space:nowrap;display:none';
document.body.appendChild(pingBadge);
const pingSamples = [];

function showPing(rtt) {
  pingSamples.push(rtt);
  if (pingSamples.length > 15) pingSamples.shift(); // khoảng 30 giây gần nhất
  const worst = Math.max(...pingSamples);
  pingBadge.textContent = `📶 ${rtt} ms · cao nhất ${worst} ms`;
  pingBadge.style.color = rtt < 100 ? '#4ade80' : rtt < 180 ? '#facc15' : '#f87171';
  pingBadge.style.display = 'block';
}

function hidePing() {
  pingSamples.length = 0;
  pingBadge.style.display = 'none';
}

const online = createOnlineManager({
  onPing: showPing,
  onStatus(text, meta) {
    if (!meta.role) hidePing();
    if (ui) ui.setP2pStatus(text, meta);
  },
  onServerState(serverState) {
    const s = match.state;
    const prevPhase = s.phase;
    const prevPaused = s.paused;
    const prevScoreL = s.scores.left;
    const prevScoreR = s.scores.right;
    const prevMode = s.mode;
    const prevDiff = s.difficulty;
    const prevWinScore = s.winScore;
    const prevRallyRule = s.rallyRule;
    const prevLeftChar = s.leftCharId;
    const prevLeft2Char = s.left2CharId;
    const prevRightChar = s.rightCharId;
    const prevRight2Char = s.right2CharId;
    const prevArena = s.arenaId;
    const prevBall = s.ballId;

    applyServerStateToMatch(s, serverState);

    const net = online.getState();
    const loadoutChanged =
      prevMode !== s.mode ||
      prevDiff !== s.difficulty ||
      prevWinScore !== s.winScore ||
      prevRallyRule !== s.rallyRule ||
      prevLeftChar !== s.leftCharId ||
      prevLeft2Char !== s.left2CharId ||
      prevRightChar !== s.rightCharId ||
      prevRight2Char !== s.right2CharId ||
      prevArena !== s.arenaId ||
      prevBall !== s.ballId;

    if (s.phase === 'menu' && loadoutChanged && ui) {
      if (net.role === 'host') {
        const is2v2 = s.mode === 'p2p2v2';
        if (is2v2 && prevLeft2Char !== s.left2CharId) {
          ui.syncGuestLoadout({ left2CharId: s.left2CharId });
        } else if (!is2v2 && prevRightChar !== s.rightCharId) {
          ui.syncGuestLoadout({ rightCharId: s.rightCharId });
        }
      } else if (net.role === 'guest') {
        ui.syncGuestLoadout({
          mode: s.mode,
          difficulty: s.difficulty,
          winScore: s.winScore,
          rallyRule: s.rallyRule,
          leftCharId: s.leftCharId,
          left2CharId: s.left2CharId,
          rightCharId: s.rightCharId,
          right2CharId: s.right2CharId,
          arenaId: s.arenaId,
          ballId: s.ballId
        });
      }
    }

    if (prevPhase !== s.phase || prevPaused !== s.paused || s.phase === 'match_over') {
      if (s.phase === 'menu' && prevPhase !== 'menu') {
        sceneRenderer.clearVfx();
        audio.setTheme('menu');
      }
      syncPauseAndInputLock();
    }

    const urgentUi =
      prevPhase !== s.phase ||
      prevPaused !== s.paused ||
      prevScoreL !== s.scores.left ||
      prevScoreR !== s.scores.right;

    if (ui && (urgentUi || onlineHudAcc >= 0.1)) {
      onlineHudAcc = 0;
      ui.updateFromMatch(s);
    }
  },
  onServerEvents(events) {
    if (!Array.isArray(events) || events.length === 0) return;
    const net = online.getState();
    const localP = getLocalOnlinePlayer(match.state, net.role);
    if (localP && events.some((ev) => (ev.type === 'ball_hit' || ev.type === 'combo_hit') && ev.playerId === localP.id)) {
      input.notifyActionConsumed();
    }
    sceneRenderer.handleEvents(events, getLocalTeam());
    audio.handleEvents(events);
    if (ui) {
      onlineHudAcc = 0;
      ui.updateFromMatch(match.state);
    }
  },
  onMatchStart(loadout) {
    audio.unlock();
    sceneRenderer.clearVfx();
    onlineInputSender.reset();
    onlineInputKeepaliveAcc = 0;
    onlineHudAcc = 0;
    match.state.mode = loadout?.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    match.setLoadout(loadout || {});
    match.state.phase = 'serve_ready';
    match.state.paused = false;
    audio.setTheme(getArenaById(match.state.arenaId).bgmTheme);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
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

// Phe của người đang cầm máy này (để hiện +1 xanh / -1 đỏ)
function getLocalTeam() {
  const mode = match.state.mode;
  return mode === 'p2p' && online.getState().role === 'guest' ? 'right' : 'left';
}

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
    onlineInputSender.reset();
    onlineInputKeepaliveAcc = 0;
    onlineHudAcc = 0;

    const concreteArenaId = resolveConcreteArenaId(cfg.arenaId, match.state.arenaId);
    const isOnline = cfg.mode === 'p2p' || cfg.mode === 'p2p2v2';

    if (isOnline) {
      if (online.getState().role === 'host') {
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
      return;
    }

    if (online.getState().roomCode) {
      online.cleanup();
      hidePing();
    }

    match.startMatch({ ...cfg, arenaId: concreteArenaId });
    audio.setTheme(getArenaById(concreteArenaId).bgmTheme);
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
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
    if (net.roomCode && net.role === 'guest') {
      online.sendGuestChar(cfg.mode === 'p2p2v2' ? cfg.left2CharId : cfg.rightCharId);
    } else if (net.roomCode && net.role === 'host') {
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
    const mode = cfg.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    online.enterRoom({
      difficulty: cfg.difficulty,
      winScore: cfg.winScore,
      rallyRule: cfg.rallyRule,
      leftCharId: cfg.leftCharId,
      left2CharId: cfg.left2CharId,
      rightCharId: cfg.rightCharId,
      right2CharId: cfg.right2CharId,
      arenaId: resolveConcreteArenaId(cfg.arenaId),
      ballId: cfg.ballId
    }, mode === 'p2p2v2' ? cfg.left2CharId : cfg.rightCharId, mode);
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
    online.joinRoom(code, guestCharId, mode);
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
    const isOnline = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';
    if (isOnline) {
      if (!nextPaused) ui.closeSettings();
      online.sendPause(nextPaused);
      return;
    }
    match.setPaused(nextPaused);
    if (!nextPaused) ui.closeSettings();
    syncPauseAndInputLock();
    ui.updateFromMatch(match.state);
    syncFocusForState();
  },
  onRestart() {
    const isOnline = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';
    if (isOnline) {
      if (online.getState().role !== 'host') return;
      audio.unlock();
      ui.closeSettings();
      sceneRenderer.clearVfx();
      const nextArena = ui.getCurrentSettings().arenaId === 'random'
        ? resolveConcreteArenaId('random', match.state.arenaId)
        : match.state.arenaId;
      online.sendRestart({ arenaId: nextArena });
      return;
    }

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
    const isOnline = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';
    if (isOnline) {
      online.sendReturnMenu();
    }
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
if (invitedRoom) {
  // Link mời: tự vào phòng cố định
  ui.selectMode(invitedMode);
  const cfg = ui.getCurrentSettings();
  online.enterRoom({
    ...cfg,
    arenaId: resolveConcreteArenaId(cfg.arenaId)
  }, invitedMode === 'p2p2v2' ? cfg.left2CharId : cfg.rightCharId, invitedMode);
}

let hudSyncAcc = 0;

loop = createGameLoop({
  fixedDt: FIXED_DT,
  maxFrameDt: MAX_FRAME_DT,
  onFixedStep(dt) {
    const net = online.getState();
    const isOnlineMatch = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';
    const isGuestRole = isOnlineMatch && net.role === 'guest';
    const is2v2 = match.state.mode === 'p2p2v2';
    const phys = match.state.phys;
    const localP = isOnlineMatch
      ? getLocalOnlinePlayer(match.state, net.role)
      : phys.p1;
    const localEnergyKey = isGuestRole ? (is2v2 ? 'left2' : 'right') : 'left';
    const localEnergy = (match.state.comboEnergy && match.state.comboEnergy[localEnergyKey]) || 0;

    input.setMatchContext({
      onGround: Boolean(localP && localP.onGround),
      inAir: Boolean(localP && !localP.onGround),
      spikeReady: localEnergy >= COMBO_MAX_ENERGY,
      energy: localEnergy
    });

    // Authoritative Colyseus online mode: clients ONLY send inputs and render server state (never simulate ball physics locally)
    if (isOnlineMatch) {
      const { p1 } = input.readInputs('ai');
      onlineHudAcc += dt;
      onlineInputKeepaliveAcc += dt;
      const packet = onlineInputSender.sample(p1, onlineInputKeepaliveAcc >= 0.1);
      if (packet) {
        onlineInputKeepaliveAcc = 0;
        online.sendInput(packet);
      }
      return;
    }

    const { p1, p2 } = input.readInputs(match.state.mode);
    const { events } = match.step(dt, p1, p2);
    hudSyncAcc += dt;

    if (events.length > 0) {
      if (localP && events.some((ev) => (ev.type === 'ball_hit' || ev.type === 'combo_hit') && ev.playerId === localP.id)) {
        input.notifyActionConsumed();
      }
      sceneRenderer.handleEvents(events, getLocalTeam());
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
    if (match.state.mode === 'p2p' || match.state.mode === 'p2p2v2') {
      online.sendPause(!match.state.paused);
      return;
    }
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
    const isOnline = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';
    if (!isOnline && match.state.phase !== 'menu' && match.state.phase !== 'match_over' && !match.state.paused) {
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
