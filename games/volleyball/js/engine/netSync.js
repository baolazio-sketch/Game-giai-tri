import {
  COURT_HALF_W,
  GROUND_Y,
  CEILING_Y,
  NET_HALF_W,
  PLAYER_R,
  BALL_R,
  HIT_COOLDOWN
} from '../config.js';

export const INTERP_DELAY_MS = 100;
export const HIT_LAG_COMP_TOLERANCE = 1.5;
export const MAX_BALL_FRAME_SNAP = 0.55;

export function r2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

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
 * Guest-side input encoder with monotonic edge counters (O1).
 * Ensures fast tap-and-release presses (jump, action, SPIKE) are never lost
 * even when multiple packets coalesce during network bursts.
 */
export function createGuestInputSender() {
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

/**
 * Host-side input decoder with monotonic press-counter pulse injection (O1).
 * Replays every incremented counter as a distinct rising-edge tick even if
 * the held bitmask already returned to 0 before the packet arrived.
 */
export function createHostInputReceiver() {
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

/**
 * Buffered 100ms interpolation for remote players on Guest (O2).
 * Avoids extrapolation jitter by interpolating smoothly between two authoritative
 * snapshots slightly in the past.
 */
export function createRemotePlayerBuffer(delayMs = INTERP_DELAY_MS) {
  const frames = [];

  return {
    clear() {
      frames.length = 0;
    },
    push(nowMs, playersMap) {
      frames.push({ ts: nowMs, players: playersMap });
      if (frames.length > 24) {
        frames.splice(0, frames.length - 24);
      }
    },
    sample(nowMs, key) {
      if (frames.length === 0) return null;
      const targetTs = nowMs - delayMs;
      if (targetTs <= frames[0].ts || frames.length === 1) {
        return frames[0].players[key] || null;
      }
      const last = frames[frames.length - 1];
      if (targetTs >= last.ts) {
        return last.players[key] || null;
      }
      for (let i = 0; i < frames.length - 1; i++) {
        const a = frames[i];
        const b = frames[i + 1];
        if (targetTs >= a.ts && targetTs <= b.ts) {
          const pa = a.players[key];
          const pb = b.players[key];
          if (!pa || !pb) return pb || pa || null;
          const span = Math.max(1, b.ts - a.ts);
          const t = Math.max(0, Math.min(1, (targetTs - a.ts) / span));
          return [
            pa[0] + (pb[0] - pa[0]) * t,
            pa[1] + (pb[1] - pa[1]) * t,
            pa[2] + (pb[2] - pa[2]) * t,
            pa[3] + (pb[3] - pa[3]) * t,
            t < 0.5 ? pa[4] : pb[4],
            pa[5] + (pb[5] - pa[5]) * t,
            t < 0.5 ? pa[6] : pb[6]
          ];
        }
      }
      return last.players[key] || null;
    }
  };
}

/**
 * Smoothly nudges the Guest's predicted ball toward the Host's authoritative
 * snapshot without exceeding MAX_BALL_FRAME_SNAP in a single frame (except hardSnap).
 */
export function reconcileBallSmooth(ball, snapBallArr, hardSnap, inLocalHitGrace = false) {
  if (!ball || !Array.isArray(snapBallArr)) return 0;
  const tx = snapBallArr[0];
  const ty = snapBallArr[1];
  const tvx = snapBallArr[2];
  const tvy = snapBallArr[3];
  const dist = Math.hypot(tx - ball.x, ty - ball.y);

  if (hardSnap) {
    ball.x = tx;
    ball.y = ty;
    ball.vx = tvx;
    ball.vy = tvy;
    ball.rot = snapBallArr[4];
    ball.isStrike = Boolean(snapBallArr[5]);
    ball.comboFx = snapBallArr[6];
    return dist;
  }

  // While waiting for Host to acknowledge our just-performed local hit,
  // don't overwrite velocity with an older pre-hit snapshot.
  if (inLocalHitGrace && dist < 2.2) {
    return 0;
  }

  let appliedSnap = 0;
  if (dist > 1e-4) {
    const desiredStep = dist * 0.42;
    const clampedStep = Math.min(dist, MAX_BALL_FRAME_SNAP, Math.max(desiredStep, dist > 1.2 ? MAX_BALL_FRAME_SNAP : desiredStep));
    const ratio = clampedStep / dist;
    ball.x += (tx - ball.x) * ratio;
    ball.y += (ty - ball.y) * ratio;
    appliedSnap = clampedStep;
  }

  ball.vx = ball.vx * 0.35 + tvx * 0.65;
  ball.vy = ball.vy * 0.35 + tvy * 0.65;
  ball.rot = snapBallArr[4];
  ball.isStrike = Boolean(snapBallArr[5]);
  ball.comboFx = snapBallArr[6];
  return appliedSnap;
}

/**
 * Host-side lag-compensated hit acceptance (O2).
 * Accepts a Guest-reported ball hit if the Host's ball is within HIT_LAG_COMP_TOLERANCE
 * of the reported hit position and the Guest's character is reasonably close.
 */
export function tryAcceptGuestHit(matchState, guestHit, is2v2) {
  if (!matchState || matchState.phase !== 'playing' || !guestHit) return null;
  const phys = matchState.phys;
  const b = phys.ball;
  const guestP = is2v2 ? phys.p1b : phys.p2;
  if (!guestP || guestP.hitCooldown > 0) return null;

  const hx = Number(guestHit.x);
  const hy = Number(guestHit.y);
  const hvx = Number(guestHit.vx);
  const hvy = Number(guestHit.vy);
  if (![hx, hy, hvx, hvy].every(Number.isFinite)) return null;

  const ballDist = Math.hypot(b.x - hx, b.y - hy);
  if (ballDist > HIT_LAG_COMP_TOLERANCE) return null;

  const playerDist = Math.hypot(guestP.x - hx, guestP.y - hy);
  if (playerDist > PLAYER_R + BALL_R + 2.0) return null;

  // Clamp velocity to sane bounds
  const spd = Math.hypot(hvx, hvy);
  const maxSpd = 26;
  const scale = spd > maxSpd ? maxSpd / spd : 1;

  b.x = Math.max(-COURT_HALF_W + BALL_R, Math.min(COURT_HALF_W - BALL_R, b.x + (hx - b.x) * 0.45));
  b.y = Math.max(GROUND_Y + BALL_R, Math.min(CEILING_Y - BALL_R, b.y + (hy - b.y) * 0.45));
  b.vx = hvx * scale;
  b.vy = hvy * scale;
  b.isStrike = Boolean(guestHit.isStrike);
  b.vrot = -b.vx * 1.5;
  b.lastHitBy = guestP.id;
  guestP.hitCooldown = HIT_COOLDOWN;
  phys.deadBallTimer = 0;

  return {
    type: 'ball_hit',
    playerId: guestP.id,
    x: b.x,
    y: b.y,
    isStrike: b.isStrike,
    strikeDir: guestHit.strikeDir || null,
    validTouch: true,
    speed: Math.hypot(b.vx, b.vy),
    lagCompensated: true
  };
}
