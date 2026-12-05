import {
  FIXED_DT,
  MAX_FRAME_DT,
  COURT_HALF_W,
  GROUND_Y,
  CEILING_Y,
  NET_HALF_W,
  PLAYER_R,
  BALL_R,
  BALL_GRAVITY,
  PLAYER_MAX_SPEED,
  PLAYER_GRAVITY,
  JUMP_VELOCITY,
  COMBO_MAX_ENERGY
} from './config.js';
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
let hostSnapSeq = 0;
let lastRemoteSnapSeq = -1;
let lastGuestInputMask = -1;
let guestInputKeepaliveAcc = 0;
let guestHudAcc = 0;

function r2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

function packInputMask(inp) {
  return (inp.left ? 1 : 0) |
    (inp.right ? 2 : 0) |
    (inp.up ? 4 : 0) |
    (inp.down ? 8 : 0) |
    (inp.action ? 16 : 0) |
    (inp.combo ? 32 : 0);
}

function unpackInputMask(m) {
  if (m && typeof m === 'object') return m;
  const n = Number(m) || 0;
  return {
    left: Boolean(n & 1),
    right: Boolean(n & 2),
    up: Boolean(n & 4),
    down: Boolean(n & 8),
    action: Boolean(n & 16),
    combo: Boolean(n & 32)
  };
}

function packPlayer(p) {
  return [
    r2(p.x), r2(p.y), r2(p.vx), r2(p.vy),
    p.onGround ? 1 : 0,
    r2(p.diveTimer),
    p.diveDir || 0
  ];
}

function reconcilePlayer(localP, arr, isLocalPredicted, hardSnap) {
  if (!localP || !Array.isArray(arr)) return;
  const tx = arr[0];
  const ty = arr[1];
  const tvx = arr[2];
  const tvy = arr[3];
  const dist = Math.hypot(tx - localP.x, ty - localP.y);
  if (hardSnap || dist > 2.2) {
    localP.x = tx;
    localP.y = ty;
    localP.vx = tvx;
    localP.vy = tvy;
  } else {
    const blend = isLocalPredicted ? 0.28 : 0.55;
    localP.x += (tx - localP.x) * blend;
    localP.y += (ty - localP.y) * blend;
    localP.vx = isLocalPredicted ? (localP.vx * 0.4 + tvx * 0.6) : tvx;
    localP.vy = isLocalPredicted ? (localP.vy * 0.4 + tvy * 0.6) : tvy;
  }
  localP.onGround = Boolean(arr[4]);
  localP.diveTimer = arr[5];
  localP.diveDir = arr[6];
}

function buildSnapshot(s) {
  hostSnapSeq += 1;
  const b = s.phys.ball;
  const snap = {
    q: hostSnapSeq,
    m: s.mode,
    ph: s.phase,
    pa: s.paused ? 1 : 0,
    mt: r2(s.matchTime),
    sc: [s.scores.left, s.scores.right],
    rc: s.rallyCount,
    br: s.bestRally,
    lp: s.lastPointWinner,
    sv: s.serveSide,
    w: s.winner,
    wr: s.winReason,
    ce: [s.comboEnergy.left, s.comboEnergy.left2 || 0, s.comboEnergy.right, s.comboEnergy.right2 || 0],
    cc: [r2(s.comboCharged.left), r2(s.comboCharged.left2 || 0), r2(s.comboCharged.right), r2(s.comboCharged.right2 || 0)],
    af: [
      r2(s.afk.left.timer), s.afk.left.warned ? 1 : 0,
      r2(s.afk.left2 ? s.afk.left2.timer : 0), (s.afk.left2 && s.afk.left2.warned) ? 1 : 0,
      r2(s.afk.right.timer), s.afk.right.warned ? 1 : 0
    ],
    p1: packPlayer(s.phys.p1),
    p2: packPlayer(s.phys.p2),
    b: [r2(b.x), r2(b.y), r2(b.vx), r2(b.vy), r2(b.rot), b.isStrike ? 1 : 0, b.comboFx || null]
  };
  if (s.mode === 'p2p2v2' && s.phys.p1b && s.phys.p2b) {
    snap.p1b = packPlayer(s.phys.p1b);
    snap.p2b = packPlayer(s.phys.p2b);
  }
  return snap;
}

function applyRemoteSnapshot(snap, events) {
  if (!snap || typeof snap !== 'object') return;
  if (typeof snap.q === 'number') {
    if (snap.q <= lastRemoteSnapSeq && lastRemoteSnapSeq - snap.q < 500) {
      return; // Drop out-of-order stale packet
    }
    lastRemoteSnapSeq = snap.q;
  }

  const s = match.state;
  const prevPhase = s.phase;
  const prevScoreL = s.scores.left;
  const prevScoreR = s.scores.right;

  s.mode = snap.m;
  s.phase = snap.ph;
  s.paused = Boolean(snap.pa);
  s.matchTime = snap.mt;
  s.scores.left = snap.sc[0];
  s.scores.right = snap.sc[1];
  s.rallyCount = snap.rc;
  s.bestRally = snap.br;
  s.lastPointWinner = snap.lp;
  s.serveSide = snap.sv;
  s.winner = snap.w;
  s.winReason = snap.wr;

  s.comboEnergy.left = snap.ce[0];
  s.comboEnergy.left2 = snap.ce[1];
  s.comboEnergy.right = snap.ce[2];
  s.comboEnergy.right2 = snap.ce[3];
  s.comboCharged.left = snap.cc[0];
  s.comboCharged.left2 = snap.cc[1];
  s.comboCharged.right = snap.cc[2];
  s.comboCharged.right2 = snap.cc[3];

  s.afk.left.timer = snap.af[0];
  s.afk.left.warned = Boolean(snap.af[1]);
  if (s.afk.left2) {
    s.afk.left2.timer = snap.af[2];
    s.afk.left2.warned = Boolean(snap.af[3]);
  }
  s.afk.right.timer = snap.af[4];
  s.afk.right.warned = Boolean(snap.af[5]);

  const hardSnap = prevPhase !== s.phase || s.phase === 'serve_ready';
  const is2v2 = s.mode === 'p2p2v2';
  reconcilePlayer(s.phys.p1, snap.p1, false, hardSnap);
  reconcilePlayer(s.phys.p2, snap.p2, !is2v2, hardSnap);
  if (snap.p1b && s.phys.p1b) reconcilePlayer(s.phys.p1b, snap.p1b, is2v2, hardSnap);
  if (snap.p2b && s.phys.p2b) reconcilePlayer(s.phys.p2b, snap.p2b, false, hardSnap);

  const b = s.phys.ball;
  const ba = snap.b;
  const ballDist = Math.hypot(ba[0] - b.x, ba[1] - b.y);
  if (hardSnap || ballDist > 2.4) {
    b.x = ba[0];
    b.y = ba[1];
  } else {
    b.x += (ba[0] - b.x) * 0.58;
    b.y += (ba[1] - b.y) * 0.58;
  }
  b.vx = ba[2];
  b.vy = ba[3];
  b.rot = ba[4];
  b.isStrike = Boolean(ba[5]);
  b.comboFx = ba[6];

  if (events && events.length > 0) {
    sceneRenderer.handleEvents(events);
    audio.handleEvents(events);
  }
  if (s.phase === 'match_over') {
    syncPauseAndInputLock();
  }

  const urgentUi = prevPhase !== s.phase ||
    prevScoreL !== s.scores.left ||
    prevScoreR !== s.scores.right ||
    (events && events.length > 0);
  if (urgentUi || guestHudAcc >= 0.1) {
    guestHudAcc = 0;
    ui.updateFromMatch(s);
  }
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
    if (typeof inp === 'number' || (inp && typeof inp === 'object')) {
      guestLatestInput = unpackInputMask(inp);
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
    lastRemoteSnapSeq = -1;
    lastGuestInputMask = -1;
    guestHudAcc = 0;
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
    hostSnapSeq = 0;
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
    hostSnapSeq = 0;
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

function stepGuestPrediction(s, localInput, dt) {
  if (s.paused || s.phase === 'menu' || s.phase === 'match_over') return;
  const phys = s.phys;
  const is2v2 = s.mode === 'p2p2v2';

  // Instant 0ms local prediction for Guest's own character
  const myP = is2v2 ? phys.p1b : phys.p2;
  if (myP) {
    const moveDir = (localInput.right ? 1 : 0) - (localInput.left ? 1 : 0);
    myP.vx = moveDir * PLAYER_MAX_SPEED;
    if (localInput.up && myP.onGround) {
      myP.vy = JUMP_VELOCITY;
      myP.onGround = false;
    }
  }

  const players = is2v2 && phys.p1b && phys.p2b
    ? [phys.p1, phys.p1b, phys.p2, phys.p2b]
    : [phys.p1, phys.p2];

  for (const p of players) {
    const minX = p.side < 0 ? (-COURT_HALF_W + PLAYER_R) : (NET_HALF_W + PLAYER_R + 0.08);
    const maxX = p.side < 0 ? (-NET_HALF_W - PLAYER_R - 0.08) : (COURT_HALF_W - PLAYER_R);
    p.x = Math.max(minX, Math.min(maxX, p.x + p.vx * dt));
    if (!p.onGround || p.vy > 0) {
      p.vy -= PLAYER_GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y <= GROUND_Y + PLAYER_R) {
        p.y = GROUND_Y + PLAYER_R;
        p.vy = 0;
        p.onGround = true;
      }
    }
  }

  // Smooth ballistic extrapolation for the ball between Host snapshots
  if (s.phase === 'playing' || s.phase === 'point_scored') {
    const b = phys.ball;
    b.vy -= BALL_GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += (b.vx ? -b.vx * 1.4 : 0) * dt;
    if (b.x < -COURT_HALF_W + BALL_R) { b.x = -COURT_HALF_W + BALL_R; b.vx = Math.abs(b.vx) * 0.85; }
    if (b.x > COURT_HALF_W - BALL_R) { b.x = COURT_HALF_W - BALL_R; b.vx = -Math.abs(b.vx) * 0.85; }
    if (b.y > CEILING_Y - BALL_R) { b.y = CEILING_Y - BALL_R; b.vy = -Math.abs(b.vy) * 0.8; }
    if (b.y < GROUND_Y + BALL_R) { b.y = GROUND_Y + BALL_R; b.vy = Math.abs(b.vy) * 0.7; }
  }
}

loop = createGameLoop({
  fixedDt: FIXED_DT,
  maxFrameDt: MAX_FRAME_DT,
  onFixedStep(dt) {
    const net = online.getState();
    const isOnlineMatch = match.state.mode === 'p2p' || match.state.mode === 'p2p2v2';
    const phys = match.state.phys;
    const isGuestRole = isOnlineMatch && net.role === 'guest';
    const is2v2 = match.state.mode === 'p2p2v2';
    const localP = isGuestRole ? (is2v2 ? phys.p1b : phys.p2) : phys.p1;
    const localEnergyKey = isGuestRole ? (is2v2 ? 'left2' : 'right') : 'left';
    const localEnergy = (match.state.comboEnergy && match.state.comboEnergy[localEnergyKey]) || 0;

    input.setMatchContext({
      onGround: Boolean(localP && localP.onGround),
      inAir: Boolean(localP && !localP.onGround),
      spikeReady: localEnergy >= COMBO_MAX_ENERGY,
      energy: localEnergy
    });

    // Guest: run smooth 120Hz local prediction + send compact input bitmask ONLY on change (or 10Hz keepalive)
    if (isGuestRole) {
      const { p1 } = input.readInputs('ai');
      stepGuestPrediction(match.state, p1, dt);
      guestHudAcc += dt;
      guestInputKeepaliveAcc += dt;
      const mask = packInputMask(p1);
      if (mask !== lastGuestInputMask || guestInputKeepaliveAcc >= 0.1) {
        lastGuestInputMask = mask;
        guestInputKeepaliveAcc = 0;
        online.sendGuestInput(mask);
      }
      return;
    }

    const { p1, p2 } = input.readInputs(match.state.mode);
    const effectiveP2 = (match.state.mode === 'p2p') ? guestLatestInput : p2;
    const effectiveP1b = (match.state.mode === 'p2p2v2') ? guestLatestInput : undefined;
    const { events } = match.step(dt, p1, effectiveP2, effectiveP1b);
    hudSyncAcc += dt;

    if (events.length > 0) {
      if (localP && events.some((ev) => (ev.type === 'ball_hit' || ev.type === 'combo_hit') && ev.playerId === localP.id)) {
        input.notifyActionConsumed();
      }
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
      const hasCriticalEvent = pendingNetEvents.some((e) =>
        e.type === 'ground_score' || e.type === 'match_over' || e.type === 'combo_hit'
      );
      // Cap Host snapshot rate to 20Hz (50ms) so MQTT relay never builds up TCP bufferbloat
      if (netSendAcc >= 1 / 20 || hasCriticalEvent) {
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
