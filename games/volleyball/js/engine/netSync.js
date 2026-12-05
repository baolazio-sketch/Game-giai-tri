export function packInputMask(inp) {
  if (!inp) return 0;
  return (inp.left ? 1 : 0) |
    (inp.right ? 2 : 0) |
    (inp.up ? 4 : 0) |
    (inp.down ? 8 : 0) |
    (inp.action ? 16 : 0) |
    (inp.combo ? 32 : 0);
}

export function unpackInputMask(m) {
  if (m && typeof m === 'object' && 'left' in m) {
    return {
      left: Boolean(m.left),
      right: Boolean(m.right),
      up: Boolean(m.up),
      down: Boolean(m.down),
      action: Boolean(m.action),
      combo: Boolean(m.combo)
    };
  }
  const n = Number(m && typeof m === 'object' ? m.m : m) || 0;
  return {
    left: Boolean(n & 1),
    right: Boolean(n & 2),
    up: Boolean(n & 4),
    down: Boolean(n & 8),
    action: Boolean(n & 16),
    combo: Boolean(n & 32)
  };
}

/**
 * Client-side input encoder with monotonic press counters.
 * Ensures fast tap-and-release presses (up, action, combo) are never dropped
 * even when multiple packets coalesce during network bursts.
 */
export function createInputSender() {
  let prevUp = false;
  let prevAction = false;
  let prevCombo = false;
  let lastMask = -1;
  let j = 0;
  let a = 0;
  let c = 0;
  let seq = 0;

  return {
    reset() {
      prevUp = false;
      prevAction = false;
      prevCombo = false;
      lastMask = -1;
      j = 0;
      a = 0;
      c = 0;
      seq = 0;
    },
    sample(inp, forceKeepalive = false) {
      const up = Boolean(inp && inp.up);
      const action = Boolean(inp && inp.action);
      const combo = Boolean(inp && inp.combo);
      let edgeTriggered = false;
      if (up && !prevUp) { j += 1; edgeTriggered = true; }
      if (action && !prevAction) { a += 1; edgeTriggered = true; }
      if (combo && !prevCombo) { c += 1; edgeTriggered = true; }
      prevUp = up;
      prevAction = action;
      prevCombo = combo;

      const m = packInputMask(inp);
      const changed = m !== lastMask || edgeTriggered;
      if (!changed && !forceKeepalive) {
        return null;
      }
      lastMask = m;
      seq += 1;
      return { m, j, a, c, seq };
    }
  };
}

export const createGuestInputSender = createInputSender;

/**
 * Authoritative server-side input decoder with monotonic press-counter pulse injection.
 * Replays every incremented counter as a distinct rising-edge tick even if
 * the held bitmask already returned to 0 before the packet arrived.
 */
export function createInputReceiver() {
  let heldMask = 0;
  let lastSeq = -1;
  let lastJ = 0;
  let lastA = 0;
  let lastC = 0;
  let pendingJ = 0;
  let pendingA = 0;
  let pendingC = 0;
  let prevOutUp = false;
  let prevOutAction = false;
  let prevOutCombo = false;

  return {
    reset() {
      heldMask = 0;
      lastSeq = -1;
      lastJ = 0;
      lastA = 0;
      lastC = 0;
      pendingJ = 0;
      pendingA = 0;
      pendingC = 0;
      prevOutUp = false;
      prevOutAction = false;
      prevOutCombo = false;
    },
    receive(payload) {
      if (typeof payload === 'number') {
        heldMask = payload;
        return;
      }
      if (!payload || typeof payload !== 'object') return;
      if ('left' in payload) {
        heldMask = packInputMask(payload);
        return;
      }
      if (typeof payload.seq === 'number') {
        if (payload.seq <= lastSeq && lastSeq - payload.seq < 500) {
          return;
        }
        lastSeq = payload.seq;
      }
      heldMask = Number(payload.m) || 0;
      const jVal = Number(payload.j) || 0;
      const aVal = Number(payload.a) || 0;
      const cVal = Number(payload.c) || 0;
      if (jVal > lastJ) {
        pendingJ += Math.min(20, jVal - lastJ);
        lastJ = jVal;
      }
      if (aVal > lastA) {
        pendingA += Math.min(20, aVal - lastA);
        lastA = aVal;
      }
      if (cVal > lastC) {
        pendingC += Math.min(20, cVal - lastC);
        lastC = cVal;
      }
    },
    consumeTick() {
      const base = unpackInputMask(heldMask);
      let up = base.up;
      let action = base.action;
      let combo = base.combo;

      if (pendingJ > 0) {
        if (prevOutUp) {
          up = false; // 1-tick release so next tick produces a clean rising edge
        } else {
          up = true;
          pendingJ -= 1;
        }
      }
      if (pendingA > 0) {
        if (prevOutAction) {
          action = false;
        } else {
          action = true;
          pendingA -= 1;
        }
      }
      if (pendingC > 0) {
        if (prevOutCombo) {
          combo = false;
        } else {
          combo = true;
          pendingC -= 1;
        }
      }

      prevOutUp = up;
      prevOutAction = action;
      prevOutCombo = combo;
      return {
        left: base.left,
        right: base.right,
        up,
        down: base.down,
        action,
        combo
      };
    }
  };
}

export const createHostInputReceiver = createInputReceiver;

function syncPlayerState(localP, remoteP) {
  if (!localP || !remoteP) return;
  localP.x = Number(remoteP.x) || 0;
  localP.y = Number(remoteP.y) || 0;
  localP.vx = Number(remoteP.vx) || 0;
  localP.vy = Number(remoteP.vy) || 0;
  localP.onGround = Boolean(remoteP.onGround);
  localP.diveTimer = Number(remoteP.diveTimer) || 0;
  localP.diveDir = Number(remoteP.diveDir) || 0;
  if (typeof remoteP.facing === 'number' && remoteP.facing !== 0) {
    localP.facing = remoteP.facing;
  }
}

/**
 * Pure client-side state mirror: applies authoritative Colyseus server state
 * directly onto match.state without running any client ball/player physics.
 */
export function applyServerStateToMatch(matchState, serverState) {
  if (!matchState || !serverState) return;

  if (serverState.mode) matchState.mode = serverState.mode;
  if (serverState.difficulty) matchState.difficulty = serverState.difficulty;
  if (typeof serverState.winScore === 'number' && serverState.winScore > 0) {
    matchState.winScore = serverState.winScore;
  }
  if (serverState.rallyRule) matchState.rallyRule = serverState.rallyRule;
  if (typeof serverState.continuousDuration === 'number' && serverState.continuousDuration > 0) {
    matchState.continuousDuration = serverState.continuousDuration;
  }

  if (serverState.leftCharId) matchState.leftCharId = serverState.leftCharId;
  if (serverState.left2CharId) matchState.left2CharId = serverState.left2CharId;
  if (serverState.rightCharId) matchState.rightCharId = serverState.rightCharId;
  if (serverState.right2CharId) matchState.right2CharId = serverState.right2CharId;
  if (serverState.arenaId) matchState.arenaId = serverState.arenaId;
  if (serverState.ballId) matchState.ballId = serverState.ballId;

  if (serverState.phase) matchState.phase = serverState.phase;
  matchState.paused = Boolean(serverState.paused);
  matchState.matchTime = Number(serverState.matchTime) || 0;

  matchState.scores.left = Number(serverState.scoreLeft) || 0;
  matchState.scores.right = Number(serverState.scoreRight) || 0;
  matchState.rallyCount = Number(serverState.rallyCount) || 0;
  matchState.bestRally = Number(serverState.bestRally) || 0;
  matchState.lastPointWinner = serverState.lastPointWinner || null;
  matchState.serveSide = serverState.serveSide || 'left';
  matchState.winner = serverState.winner || null;
  matchState.winReason = serverState.winReason || null;

  matchState.comboEnergy.left = Number(serverState.ceLeft) || 0;
  matchState.comboEnergy.left2 = Number(serverState.ceLeft2) || 0;
  matchState.comboEnergy.right = Number(serverState.ceRight) || 0;
  matchState.comboEnergy.right2 = Number(serverState.ceRight2) || 0;

  matchState.comboCharged.left = Number(serverState.ccLeft) || 0;
  matchState.comboCharged.left2 = Number(serverState.ccLeft2) || 0;
  matchState.comboCharged.right = Number(serverState.ccRight) || 0;
  matchState.comboCharged.right2 = Number(serverState.ccRight2) || 0;

  matchState.afk.left.timer = Number(serverState.afkLeftTimer) || 0;
  matchState.afk.left.warned = Boolean(serverState.afkLeftWarned);
  if (matchState.afk.left2) {
    matchState.afk.left2.timer = Number(serverState.afkLeft2Timer) || 0;
    matchState.afk.left2.warned = Boolean(serverState.afkLeft2Warned);
  }
  matchState.afk.right.timer = Number(serverState.afkRightTimer) || 0;
  matchState.afk.right.warned = Boolean(serverState.afkRightWarned);

  const phys = matchState.phys;
  syncPlayerState(phys.p1, serverState.p1);
  syncPlayerState(phys.p1b, serverState.p1b);
  syncPlayerState(phys.p2, serverState.p2);
  syncPlayerState(phys.p2b, serverState.p2b);

  if (serverState.ball && phys.ball) {
    const rb = serverState.ball;
    phys.ball.x = Number(rb.x) || 0;
    phys.ball.y = Number(rb.y) || 0;
    phys.ball.vx = Number(rb.vx) || 0;
    phys.ball.vy = Number(rb.vy) || 0;
    phys.ball.rot = Number(rb.rot) || 0;
    phys.ball.isStrike = Boolean(rb.isStrike);
    phys.ball.comboFx = rb.comboArchetype
      ? {
          archetype: rb.comboArchetype,
          colorPrimary: rb.comboColorPrimary || '#fde047',
          colorSecondary: rb.comboColorSecondary || '#f97316',
          ownerSide: rb.comboOwnerSide || 'left',
          age: Number(rb.comboAge) || 0
        }
      : null;
  }
}
