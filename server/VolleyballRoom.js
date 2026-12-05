import { Room } from '@colyseus/core';
import { FIXED_DT, MAX_FRAME_DT, WIN_SCORE_OPTIONS } from '../games/volleyball/js/config.js';
import { createMatchController } from '../games/volleyball/js/engine/match.js';
import { createInputReceiver } from '../games/volleyball/js/engine/netSync.js';
import { VolleyballState } from './VolleyballState.js';

// Số giây giữ chỗ khi một người rớt mạng (vd: chuyển sang Zalo để gửi mã phòng)
const RECONNECT_SECONDS = 60;

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existingCodes) {
  for (let attempt = 0; attempt < 120; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  return ('V' + Date.now().toString(36).toUpperCase()).slice(-6);
}

function copyPlayerToSchema(schemaP, physP) {
  if (!schemaP || !physP) return;
  schemaP.x = Number(physP.x) || 0;
  schemaP.y = Number(physP.y) || 0;
  schemaP.vx = Number(physP.vx) || 0;
  schemaP.vy = Number(physP.vy) || 0;
  schemaP.onGround = Boolean(physP.onGround);
  schemaP.diveTimer = Number(physP.diveTimer) || 0;
  schemaP.diveDir = Number(physP.diveDir) || 0;
  schemaP.facing = Number(physP.facing) || 1;
}

export class VolleyballRoom extends Room {
  static activeRoomCodes = new Set();

  onCreate(options = {}) {
    const code = generateRoomCode(VolleyballRoom.activeRoomCodes);
    VolleyballRoom.activeRoomCodes.add(code);
    this.roomId = code;
    this.maxClients = 2;
    this.setPrivate(true);

    this.match = createMatchController();
    this.hostInput = createInputReceiver();
    this.guestInput = createInputReceiver();
    this.accumulator = 0;

    const initLoadout = options.loadout || {};
    const initMode = initLoadout.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    this.match.state.mode = initMode;
    if (WIN_SCORE_OPTIONS.includes(Number(initLoadout.winScore))) {
      this.match.state.winScore = Number(initLoadout.winScore);
    }
    this.match.setLoadout(initLoadout);
    this.match.returnToMenu();

    this.state = new VolleyballState();
    this.state.roomCode = code;
    this.syncStateFromMatch();

    this.onMessage('input', (client, payload) => {
      if (client.sessionId === this.state.hostSessionId) {
        this.hostInput.receive(payload);
      } else if (client.sessionId === this.state.guestSessionId) {
        this.guestInput.receive(payload);
      }
    });

    this.onMessage('loadout', (client, payload) => {
      if (!payload || typeof payload !== 'object') return;
      if (client.sessionId === this.state.hostSessionId) {
        if (payload.mode === 'p2p' || payload.mode === 'p2p2v2') {
          this.match.state.mode = payload.mode;
        }
        if (WIN_SCORE_OPTIONS.includes(Number(payload.winScore))) {
          this.match.state.winScore = Number(payload.winScore);
        }
        this.match.setLoadout(payload);
        this.syncStateFromMatch();
      } else if (client.sessionId === this.state.guestSessionId && payload.charId) {
        const patch = this.match.state.mode === 'p2p2v2'
          ? { left2CharId: payload.charId }
          : { rightCharId: payload.charId };
        this.match.setLoadout(patch);
        this.syncStateFromMatch();
      }
    });

    this.onMessage('start', (client, payload) => {
      if (client.sessionId !== this.state.hostSessionId) return;
      const msg = payload && typeof payload === 'object' ? payload : {};
      const nextMode = (msg.mode === 'p2p2v2' || this.match.state.mode === 'p2p2v2') ? 'p2p2v2' : 'p2p';
      this.hostInput.reset();
      this.guestInput.reset();
      this.accumulator = 0;
      this.match.startMatch({
        mode: nextMode,
        difficulty: msg.difficulty || this.match.state.difficulty,
        winScore: msg.winScore || this.match.state.winScore,
        rallyRule: msg.rallyRule || this.match.state.rallyRule,
        leftCharId: msg.leftCharId || this.match.state.leftCharId,
        left2CharId: msg.left2CharId || this.match.state.left2CharId,
        rightCharId: msg.rightCharId || this.match.state.rightCharId,
        right2CharId: msg.right2CharId || this.match.state.right2CharId,
        arenaId: msg.arenaId || this.match.state.arenaId,
        ballId: msg.ballId || this.match.state.ballId
      });
      this.syncStateFromMatch();
      this.broadcast('match_start', this.buildLoadoutSnapshot());
    });

    this.onMessage('restart', (client, payload) => {
      if (client.sessionId !== this.state.hostSessionId) return;
      const msg = payload && typeof payload === 'object' ? payload : {};
      this.hostInput.reset();
      this.guestInput.reset();
      this.accumulator = 0;
      if (msg.arenaId && msg.arenaId !== 'random') {
        this.match.setLoadout({ arenaId: msg.arenaId });
      }
      this.match.restartMatch();
      this.syncStateFromMatch();
      this.broadcast('match_start', this.buildLoadoutSnapshot());
    });

    this.onMessage('pause', (client, payload) => {
      if (client.sessionId !== this.state.hostSessionId && client.sessionId !== this.state.guestSessionId) return;
      if (this.match.state.phase === 'menu' || this.match.state.phase === 'match_over') return;
      this.match.setPaused(Boolean(payload && payload.paused));
      this.syncStateFromMatch();
    });

    this.onMessage('return_menu', (client) => {
      if (client.sessionId !== this.state.hostSessionId && client.sessionId !== this.state.guestSessionId) return;
      this.hostInput.reset();
      this.guestInput.reset();
      this.accumulator = 0;
      this.match.returnToMenu();
      this.syncStateFromMatch();
    });

    this.onMessage('ping', (client, payload) => {
      client.send('pong', { t: payload && typeof payload.t === 'number' ? payload.t : Date.now() });
    });

    this.patchRate = 1000 / 30;
    this.setSimulationInterval((deltaMs) => this.stepSimulation(deltaMs), 1000 / 60);
  }

  buildLoadoutSnapshot() {
    const s = this.match.state;
    return {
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
    };
  }

  syncStateFromMatch() {
    const ms = this.match.state;
    const st = this.state;

    st.mode = ms.mode;
    st.difficulty = ms.difficulty;
    st.rallyRule = ms.rallyRule;
    st.leftCharId = ms.leftCharId;
    st.left2CharId = ms.left2CharId;
    st.rightCharId = ms.rightCharId;
    st.right2CharId = ms.right2CharId;
    st.arenaId = ms.arenaId;
    st.ballId = ms.ballId;

    st.phase = ms.phase;
    st.paused = Boolean(ms.paused);
    st.winScore = Number(ms.winScore) || 5;
    st.continuousDuration = Number(ms.continuousDuration) || 90;
    st.matchTime = Number(ms.matchTime) || 0;

    st.scoreLeft = Number(ms.scores.left) || 0;
    st.scoreRight = Number(ms.scores.right) || 0;
    st.rallyCount = Number(ms.rallyCount) || 0;
    st.bestRally = Number(ms.bestRally) || 0;
    st.lastPointWinner = ms.lastPointWinner || '';
    st.serveSide = ms.serveSide || 'left';
    st.winner = ms.winner || '';
    st.winReason = ms.winReason || '';

    st.ceLeft = Number(ms.comboEnergy.left) || 0;
    st.ceLeft2 = Number(ms.comboEnergy.left2) || 0;
    st.ceRight = Number(ms.comboEnergy.right) || 0;
    st.ceRight2 = Number(ms.comboEnergy.right2) || 0;
    st.ccLeft = Number(ms.comboCharged.left) || 0;
    st.ccLeft2 = Number(ms.comboCharged.left2) || 0;
    st.ccRight = Number(ms.comboCharged.right) || 0;
    st.ccRight2 = Number(ms.comboCharged.right2) || 0;

    st.afkLeftTimer = Number(ms.afk.left.timer) || 0;
    st.afkLeftWarned = Boolean(ms.afk.left.warned);
    st.afkLeft2Timer = Number(ms.afk.left2 ? ms.afk.left2.timer : 0) || 0;
    st.afkLeft2Warned = Boolean(ms.afk.left2 && ms.afk.left2.warned);
    st.afkRightTimer = Number(ms.afk.right.timer) || 0;
    st.afkRightWarned = Boolean(ms.afk.right.warned);

    copyPlayerToSchema(st.p1, ms.phys.p1);
    copyPlayerToSchema(st.p1b, ms.phys.p1b);
    copyPlayerToSchema(st.p2, ms.phys.p2);
    copyPlayerToSchema(st.p2b, ms.phys.p2b);

    const b = ms.phys.ball;
    st.ball.x = Number(b.x) || 0;
    st.ball.y = Number(b.y) || 0;
    st.ball.vx = Number(b.vx) || 0;
    st.ball.vy = Number(b.vy) || 0;
    st.ball.rot = Number(b.rot) || 0;
    st.ball.isStrike = Boolean(b.isStrike);

    if (b.comboFx) {
      st.ball.comboArchetype = String(b.comboFx.archetype || '');
      st.ball.comboColorPrimary = String(b.comboFx.colorPrimary || '');
      st.ball.comboColorSecondary = String(b.comboFx.colorSecondary || '');
      st.ball.comboOwnerSide = String(b.comboFx.ownerSide || '');
      st.ball.comboAge = Number(b.comboFx.age) || 0;
    } else {
      st.ball.comboArchetype = '';
      st.ball.comboColorPrimary = '';
      st.ball.comboColorSecondary = '';
      st.ball.comboOwnerSide = '';
      st.ball.comboAge = 0;
    }
  }

  stepSimulation(deltaMs) {
    const ms = this.match.state;
    if (ms.paused || ms.phase === 'menu' || ms.phase === 'match_over') {
      return;
    }

    const frameDt = Math.min(MAX_FRAME_DT, Math.max(0, (Number(deltaMs) || 0) / 1000));
    this.accumulator += frameDt;
    const is2v2 = ms.mode === 'p2p2v2';
    const collectedEvents = [];

    while (this.accumulator >= FIXED_DT) {
      const p1Inp = this.hostInput.consumeTick();
      const gInp = this.guestInput.consumeTick();
      const { events } = this.match.step(
        FIXED_DT,
        p1Inp,
        is2v2 ? undefined : gInp,
        is2v2 ? gInp : undefined
      );
      if (events && events.length > 0) {
        collectedEvents.push(...events);
      }
      this.accumulator -= FIXED_DT;
      this.state.tick += 1;
    }

    this.syncStateFromMatch();
    if (collectedEvents.length > 0) {
      this.broadcast('events', collectedEvents);
    }
  }

  onJoin(client, options = {}) {
    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
      return;
    }

    this.state.guestSessionId = client.sessionId;
    if (options.charId) {
      const patch = this.match.state.mode === 'p2p2v2'
        ? { left2CharId: options.charId }
        : { rightCharId: options.charId };
      this.match.setLoadout(patch);
      this.syncStateFromMatch();
    }

    // Broadcast only to already-joined Host (never enqueue on JOINING client)
    this.broadcast('peer_joined', {
      roomCode: this.roomId,
      mode: this.state.mode
    }, { except: client });
  }

  async onLeave(client, consented) {
    // Rớt mạng (không phải chủ động thoát): giữ phòng và chờ nối lại
    if (!consented) {
      const receiver = client.sessionId === this.state.hostSessionId ? this.hostInput : this.guestInput;
      receiver.receive({ m: 0 }); // nhả hết nút đang giữ
      const phase = this.match.state.phase;
      if (phase !== 'menu' && phase !== 'match_over') {
        this.match.setPaused(true);
        this.syncStateFromMatch();
      }
      try {
        await this.allowReconnection(client, RECONNECT_SECONDS);
        return;
      } catch (_) {
        // Hết thời gian chờ: xử lý như đã rời phòng
      }
    }

    if (client.sessionId === this.state.guestSessionId) {
      this.state.guestSessionId = '';
      this.guestInput.reset();
      this.match.returnToMenu();
      this.syncStateFromMatch();
      this.broadcast('peer_left', { who: 'guest' });
    } else if (client.sessionId === this.state.hostSessionId) {
      this.state.hostSessionId = '';
      this.hostInput.reset();
      this.match.returnToMenu();
      this.syncStateFromMatch();
      this.broadcast('peer_left', { who: 'host' });
      this.disconnect();
    }
  }

  onDispose() {
    VolleyballRoom.activeRoomCodes.delete(this.roomId);
  }
}
