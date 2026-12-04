import {
  COURT_HALF_W,
  NET_HALF_W,
  PLAYER_R,
  BALL_R,
  DEFAULT_WIN_SCORE,
  WIN_SCORE_OPTIONS,
  SERVE_READY_DURATION,
  POINT_CELEBRATION_DURATION
} from '../config.js';
import {
  createPhysicsState,
  resetEntitiesForServe,
  stepPhysics
} from './physics.js';

const NEUTRAL_INPUT = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  action: false
});

/**
 * Clean Phase 1 sparring AI (no teleporting or future-cheat; moves via regular inputs).
 * Full 3-difficulty AI (Easy / Normal / Hard) will expand on this in Phase 2.
 */
export function computeBasicAiInput(phys) {
  const b = phys.ball;
  const p = phys.p2;
  const inp = { left: false, right: false, up: false, down: false, action: false };

  let targetX = 4.5;
  if (b.x > -0.6 || b.vx > 0.6) {
    const estT = Math.max(0.05, Math.min(0.45, (b.y - BALL_R) / Math.max(2.5, Math.abs(b.vy) + 3.0)));
    targetX = b.x + b.vx * estT * 0.7;
    targetX = Math.max(NET_HALF_W + PLAYER_R + 0.15, Math.min(COURT_HALF_W - PLAYER_R - 0.1, targetX));
  }

  if (p.x < targetX - 0.25) inp.right = true;
  else if (p.x > targetX + 0.25) inp.left = true;

  const dist = Math.hypot(b.x - p.x, b.y - p.y);
  if (b.x > 0 && b.y > 1.8 && b.y < 5.0 && dist < 2.6 && p.onGround) {
    inp.up = true;
  }

  if (b.x > 0 && dist < 1.55 && p.y > PLAYER_R + 0.45 && b.y > 1.7) {
    inp.action = true;
    inp.left = true;
  }

  return inp;
}

export function createMatchController() {
  const phys = createPhysicsState();
  const state = {
    mode: 'practice', // 'practice' | 'ai' | 'pvp'
    winScore: DEFAULT_WIN_SCORE,
    phase: 'menu', // 'menu' | 'serve_ready' | 'playing' | 'point_scored' | 'match_over'
    paused: false,
    scores: { left: 0, right: 0 },
    rallyCount: 0,
    bestRally: 0,
    lastTouchSide: null,
    serveSide: 'left',
    phaseTimer: 0,
    winner: null, // 'left' | 'right' | null
    phys
  };

  function validateWinScore(v) {
    return WIN_SCORE_OPTIONS.includes(v) ? v : DEFAULT_WIN_SCORE;
  }

  function startMatch({ mode = 'practice', winScore = DEFAULT_WIN_SCORE } = {}) {
    state.mode = ['practice', 'ai', 'pvp'].includes(mode) ? mode : 'practice';
    state.winScore = validateWinScore(Number(winScore));
    state.scores.left = 0;
    state.scores.right = 0;
    state.rallyCount = 0;
    state.bestRally = 0;
    state.lastTouchSide = null;
    state.serveSide = 'left';
    state.winner = null;
    state.paused = false;

    resetEntitiesForServe(phys, state.serveSide);
    if (state.mode === 'practice') {
      state.phase = 'playing';
      state.phaseTimer = 0;
    } else {
      state.phase = 'serve_ready';
      state.phaseTimer = SERVE_READY_DURATION;
    }
    return state;
  }

  function restartMatch() {
    return startMatch({ mode: state.mode, winScore: state.winScore });
  }

  function resetPracticeBall() {
    if (state.mode !== 'practice') return;
    resetEntitiesForServe(phys, 'left');
    state.rallyCount = 0;
    state.lastTouchSide = null;
  }

  function setPaused(paused) {
    state.paused = Boolean(paused);
  }

  function returnToMenu() {
    state.phase = 'menu';
    state.paused = false;
    state.phaseTimer = 0;
    resetEntitiesForServe(phys, 'left');
  }

  function step(dt, p1Input = NEUTRAL_INPUT, p2Input = NEUTRAL_INPUT) {
    if (state.paused || state.phase === 'menu' || state.phase === 'match_over') {
      return { events: [], state };
    }

    const effectiveP2Input = state.mode === 'ai'
      ? computeBasicAiInput(phys)
      : state.mode === 'pvp'
        ? p2Input
        : (p2Input === NEUTRAL_INPUT ? computeBasicAiInput(phys) : p2Input);

    if (state.phase === 'serve_ready') {
      const events = stepPhysics(phys, p1Input, effectiveP2Input, dt, {
        mode: 'match',
        allowScoring: false,
        freezeBall: true
      });
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'playing';
        state.phaseTimer = 0;
      }
      return { events, state };
    }

    if (state.phase === 'point_scored') {
      const events = stepPhysics(phys, p1Input, effectiveP2Input, dt, {
        mode: 'match',
        allowScoring: false,
        freezeBall: false
      });
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        if (state.scores.left >= state.winScore || state.scores.right >= state.winScore) {
          state.phase = 'match_over';
          state.winner = state.scores.left >= state.winScore ? 'left' : 'right';
          events.push({ type: 'match_over', winner: state.winner });
        } else {
          resetEntitiesForServe(phys, state.serveSide);
          state.phase = 'serve_ready';
          state.phaseTimer = SERVE_READY_DURATION;
        }
      }
      return { events, state };
    }

    // Active play ('playing')
    const isPractice = state.mode === 'practice';
    const events = stepPhysics(phys, p1Input, effectiveP2Input, dt, {
      mode: isPractice ? 'practice' : 'match',
      allowScoring: !isPractice,
      freezeBall: false
    });

    for (const ev of events) {
      if (ev.type === 'ball_hit') {
        state.rallyCount += 1;
        state.bestRally = Math.max(state.bestRally, state.rallyCount);
        state.lastTouchSide = ev.playerId;
      } else if (ev.type === 'ground_bounce' && isPractice) {
        state.rallyCount = 0;
      } else if (ev.type === 'ground_score' && !isPractice) {
        const winnerSide = ev.loserSide === 'left' ? 'right' : 'left';
        state.scores[winnerSide] += 1;
        state.serveSide = ev.loserSide === 'left' ? 'right' : 'left';
        state.rallyCount = 0;
        state.phase = 'point_scored';
        state.phaseTimer = POINT_CELEBRATION_DURATION;
        ev.winnerSide = winnerSide;
      }
    }

    return { events, state };
  }

  return {
    state,
    startMatch,
    restartMatch,
    resetPracticeBall,
    setPaused,
    returnToMenu,
    step
  };
}
