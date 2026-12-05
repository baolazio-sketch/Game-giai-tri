import {
  COURT_HALF_W,
  NET_HALF_W,
  PLAYER_R,
  BALL_R,
  BALL_GRAVITY,
  DEFAULT_AI_DIFFICULTY,
  AI_DIFFICULTIES
} from '../config.js';

const AI_PROFILES = {
  easy: {
    decisionInterval: 0.24,
    posError: 1.05,
    horizonCap: 0.35,
    homeX: 4.9,
    jumpProb: 0.42,
    strikeProb: 0.18,
    diveAllowed: false,
    comboProb: 0.35
  },
  normal: {
    decisionInterval: 0.13,
    posError: 0.42,
    horizonCap: 0.55,
    homeX: 4.4,
    jumpProb: 0.72,
    strikeProb: 0.52,
    diveAllowed: true,
    diveProb: 0.35,
    comboProb: 0.70
  },
  hard: {
    decisionInterval: 0.065,
    posError: 0.14,
    horizonCap: 0.72,
    homeX: 4.1,
    jumpProb: 0.90,
    strikeProb: 0.82,
    diveAllowed: true,
    diveProb: 0.78,
    comboProb: 0.95
  }
};

function predictBallX(b, horizonCap) {
  // Predict from current observable state only (no future-peeking beyond ballistic gravity)
  const targetY = PLAYER_R + BALL_R * 0.9;
  if (b.y <= targetY) return b.x;
  const disc = b.vy * b.vy + 2 * BALL_GRAVITY * (b.y - targetY);
  let t = (b.vy + Math.sqrt(Math.max(0, disc))) / BALL_GRAVITY;
  t = Math.max(0.04, Math.min(horizonCap, t));
  let x = b.x + b.vx * t;
  const maxX = COURT_HALF_W - BALL_R;
  if (x > maxX) x = maxX - (x - maxX) * 0.85;
  return x;
}

export function createAiController(initialDifficulty = DEFAULT_AI_DIFFICULTY) {
  let difficulty = AI_PROFILES[initialDifficulty] ? initialDifficulty : DEFAULT_AI_DIFFICULTY;
  let decisionTimer = 0;
  let cachedOffset = 0;
  let cachedTargetX = 4.5;
  let seed = 1337;

  function nextRand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  return {
    setDifficulty(nextDiff) {
      difficulty = AI_DIFFICULTIES.includes(nextDiff) ? nextDiff : DEFAULT_AI_DIFFICULTY;
    },
    getDifficulty() {
      return difficulty;
    },
    reset() {
      decisionTimer = 0;
      cachedOffset = 0;
      cachedTargetX = AI_PROFILES[difficulty].homeX;
    },
    step(phys, dt, { canCombo = false } = {}) {
      const prof = AI_PROFILES[difficulty];
      const b = phys.ball;
      const p = phys.p2;
      const minX = NET_HALF_W + PLAYER_R + 0.14;
      const maxX = COURT_HALF_W - PLAYER_R - 0.1;

      decisionTimer -= dt;
      if (decisionTimer <= 0) {
        decisionTimer = prof.decisionInterval;
        cachedOffset = (nextRand() * 2 - 1) * prof.posError;

        if (b.x > -0.6 || b.vx > 0.5) {
          const predX = predictBallX(b, prof.horizonCap);
          cachedTargetX = Math.max(minX, Math.min(maxX, predX + cachedOffset));
        } else {
          cachedTargetX = Math.max(minX, Math.min(maxX, prof.homeX + cachedOffset * 0.4));
        }
      }

      const input = { left: false, right: false, up: false, down: false, action: false, combo: false };
      if (p.x < cachedTargetX - 0.2) input.right = true;
      else if (p.x > cachedTargetX + 0.2) input.left = true;

      const dist = Math.hypot(b.x - p.x, b.y - p.y);
      const ballOnRight = b.x > 0;

      // Jump to intercept high balls
      if (ballOnRight && b.y > 2.0 && b.y < 5.6 && dist < PLAYER_R + BALL_R + 1.5 && p.onGround) {
        if (nextRand() < prof.jumpProb) input.up = true;
      }

      // Aerial strike or combo
      if (ballOnRight && dist < PLAYER_R + BALL_R + 0.45 && p.y > PLAYER_R + 0.42 && b.y > 1.8) {
        if (canCombo && nextRand() < prof.comboProb) {
          input.combo = true;
        }
        if (nextRand() < prof.strikeProb) {
          input.action = true;
          input.left = true;
          if (difficulty === 'hard' && b.y > p.y + 0.25) input.down = true;
        }
      }

      // Emergency dive save for dropping balls far from AI
      if (
        prof.diveAllowed &&
        ballOnRight &&
        p.onGround &&
        p.diveCooldown <= 0 &&
        b.y < 2.25 &&
        b.vy < -1.5 &&
        Math.abs(b.x - p.x) > 1.25 &&
        Math.abs(b.x - p.x) < 2.85 &&
        nextRand() < prof.diveProb
      ) {
        input.action = true;
        if (b.x < p.x) input.left = true;
        else input.right = true;
      }

      return input;
    }
  };
}

export function createAiPairController(initialDifficulty = DEFAULT_AI_DIFFICULTY) {
  let difficulty = AI_PROFILES[initialDifficulty] ? initialDifficulty : DEFAULT_AI_DIFFICULTY;
  let decisionTimer = 0;
  let cachedOffset = 0;
  let cachedPredX = 4.5;
  let seed = 7919;

  function nextRand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function buildBotInput(p, targetX, b, prof, canCombo) {
    const input = { left: false, right: false, up: false, down: false, action: false, combo: false };
    if (p.x < targetX - 0.22) input.right = true;
    else if (p.x > targetX + 0.22) input.left = true;

    const dist = Math.hypot(b.x - p.x, b.y - p.y);
    const ballOnRight = b.x > 0;

    if (ballOnRight && b.y > 2.0 && b.y < 5.6 && dist < PLAYER_R + BALL_R + 1.45 && p.onGround) {
      if (nextRand() < prof.jumpProb) input.up = true;
    }

    if (ballOnRight && dist < PLAYER_R + BALL_R + 0.45 && p.y > PLAYER_R + 0.42 && b.y > 1.8) {
      if (canCombo && nextRand() < prof.comboProb) input.combo = true;
      if (nextRand() < prof.strikeProb) {
        input.action = true;
        input.left = true;
        if (difficulty === 'hard' && b.y > p.y + 0.25) input.down = true;
      }
    }

    if (
      prof.diveAllowed &&
      ballOnRight &&
      p.onGround &&
      p.diveCooldown <= 0 &&
      b.y < 2.25 &&
      b.vy < -1.5 &&
      Math.abs(b.x - p.x) > 1.25 &&
      Math.abs(b.x - p.x) < 2.85 &&
      nextRand() < prof.diveProb * 0.75
    ) {
      input.action = true;
      if (b.x < p.x) input.left = true;
      else input.right = true;
    }

    return input;
  }

  return {
    setDifficulty(nextDiff) {
      difficulty = AI_PROFILES[nextDiff] ? nextDiff : DEFAULT_AI_DIFFICULTY;
    },
    reset() {
      decisionTimer = 0;
      cachedOffset = 0;
      cachedPredX = 4.5;
    },
    stepPair(phys, dt, { canCombo1 = false, canCombo2 = false } = {}) {
      const prof = AI_PROFILES[difficulty];
      const b = phys.ball;
      // Ai đang đứng xa lưới hơn thì giữ phía sau (tránh hai máy húc nhau)
      const swapped = phys.p2.x < phys.p2b.x;
      const pBack = swapped ? phys.p2b : phys.p2;
      const pFront = swapped ? phys.p2 : phys.p2b;
      const minX = NET_HALF_W + PLAYER_R + 0.14;
      const maxX = COURT_HALF_W - PLAYER_R - 0.1;
      const clampX = (x) => Math.max(minX, Math.min(maxX, x));

      decisionTimer -= dt;
      if (decisionTimer <= 0) {
        decisionTimer = prof.decisionInterval;
        cachedOffset = (nextRand() * 2 - 1) * prof.posError;
        cachedPredX = clampX(predictBallX(b, prof.horizonCap) + cachedOffset);
      }

      const ballComing = b.x > -0.6 || b.vx > 0.5;
      let targetBack = 6.0;
      let targetFront = 2.5;

      if (ballComing) {
        const dBack = Math.abs(pBack.x - cachedPredX);
        const dFront = Math.abs(pFront.x - cachedPredX);
        if (dFront <= dBack + 0.4 && cachedPredX < 5.2) {
          targetFront = cachedPredX;
          targetBack = clampX(Math.max(5.5, cachedPredX + 2.8));
        } else {
          targetBack = cachedPredX;
          targetFront = clampX(Math.min(3.4, cachedPredX - 2.6));
        }
      }

      return {
        p2: buildBotInput(phys.p2, swapped ? targetFront : targetBack, b, prof, canCombo1),
        p2b: buildBotInput(phys.p2b, swapped ? targetBack : targetFront, b, prof, canCombo2)
      };
    }
  };
}
