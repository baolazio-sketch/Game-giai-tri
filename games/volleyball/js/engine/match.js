import {
  DEFAULT_WIN_SCORE,
  WIN_SCORE_OPTIONS,
  SERVE_READY_DURATION,
  POINT_CELEBRATION_DURATION,
  AFK_WARN_SECONDS,
  AFK_FORFEIT_SECONDS,
  DEFAULT_AI_DIFFICULTY,
  AI_DIFFICULTIES,
  DEFAULT_RALLY_RULE,
  CONTINUOUS_MATCH_DURATION
} from '../config.js';
import { getCharacterById } from '../content/characters.js';
import { getArenaById } from '../content/arenas.js';
import { getBallById } from '../content/balls.js';
import { createPhysicsState, resetEntitiesForServe, stepPhysics } from './physics.js';
import { createComboManager } from './combo.js';
import { createAiController } from './ai.js';

const NEUTRAL_INPUT = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  action: false,
  combo: false
});

function createAfkTracker() {
  return {
    left: { timer: 0, warned: false, lastX: 0, prevInput: { ...NEUTRAL_INPUT } },
    right: { timer: 0, warned: false, lastX: 0, prevInput: { ...NEUTRAL_INPUT } }
  };
}

function isValidControlActivity(p, curr, tracker) {
  const prev = tracker.prevInput;
  const freshButton =
    (!prev.up && curr.up) ||
    (!prev.action && curr.action) ||
    (!prev.combo && curr.combo) ||
    (!prev.down && curr.down) ||
    (!prev.left && curr.left) ||
    (!prev.right && curr.right);

  const movedEnough = Math.abs(p.x - tracker.lastX) >= 0.14;
  tracker.prevInput = {
    left: Boolean(curr.left),
    right: Boolean(curr.right),
    up: Boolean(curr.up),
    down: Boolean(curr.down),
    action: Boolean(curr.action),
    combo: Boolean(curr.combo)
  };
  if (movedEnough) tracker.lastX = p.x;
  return freshButton || movedEnough;
}

export function createMatchController() {
  const phys = createPhysicsState();
  const combo = createComboManager();
  const ai = createAiController(DEFAULT_AI_DIFFICULTY);
  let afkTracker = createAfkTracker();

  const state = {
    mode: 'practice', // 'practice' | 'ai' | 'pvp'
    difficulty: DEFAULT_AI_DIFFICULTY,
    winScore: DEFAULT_WIN_SCORE,
    rallyRule: DEFAULT_RALLY_RULE,
    continuousDuration: CONTINUOUS_MATCH_DURATION,
    leftCharId: 'sparky',
    rightCharId: 'blaze',
    arenaId: 'beach',
    ballId: 'cartoon',
    phase: 'menu', // 'menu' | 'serve_ready' | 'playing' | 'point_scored' | 'match_over'
    paused: false,
    scores: { left: 0, right: 0 },
    rallyCount: 0,
    bestRally: 0,
    lastTouchSide: null,
    lastPointWinner: null,
    serveSide: 'left',
    phaseTimer: 0,
    matchTime: 0,
    winner: null,
    winReason: null, // 'score' | 'afk' | 'time' | 'time_draw' | null
    comboEnergy: combo.energy,
    comboCharged: combo.chargedTimer,
    afk: {
      left: { timer: 0, warned: false },
      right: { timer: 0, warned: false }
    },
    phys
  };

  function syncAfkSnapshot() {
    state.afk.left.timer = afkTracker.left.timer;
    state.afk.left.warned = afkTracker.left.warned;
    state.afk.right.timer = afkTracker.right.timer;
    state.afk.right.warned = afkTracker.right.warned;
  }

  function resetAfk() {
    afkTracker = createAfkTracker();
    afkTracker.left.lastX = phys.p1.x;
    afkTracker.right.lastX = phys.p2.x;
    syncAfkSnapshot();
  }

  function validateWinScore(v) {
    return WIN_SCORE_OPTIONS.includes(v) ? v : DEFAULT_WIN_SCORE;
  }

  function setLoadout({ leftCharId, rightCharId, arenaId, ballId, difficulty, rallyRule } = {}) {
    if (leftCharId) state.leftCharId = getCharacterById(leftCharId).id;
    if (rightCharId) state.rightCharId = getCharacterById(rightCharId).id;
    if (arenaId) state.arenaId = getArenaById(arenaId).id;
    if (ballId) state.ballId = getBallById(ballId).id;
    if (rallyRule === 'continuous' || rallyRule === 'classic') {
      state.rallyRule = rallyRule;
    }
    if (difficulty && AI_DIFFICULTIES.includes(difficulty)) {
      state.difficulty = difficulty;
      ai.setDifficulty(difficulty);
    }
  }

  function startMatch({
    mode = state.mode,
    winScore = state.winScore,
    rallyRule = state.rallyRule,
    difficulty = state.difficulty,
    leftCharId = state.leftCharId,
    rightCharId = state.rightCharId,
    arenaId = state.arenaId,
    ballId = state.ballId
  } = {}) {
    state.mode = ['practice', 'ai', 'pvp', 'p2p'].includes(mode) ? mode : 'practice';
    state.winScore = validateWinScore(Number(winScore));
    state.continuousDuration = CONTINUOUS_MATCH_DURATION;
    setLoadout({ leftCharId, rightCharId, arenaId, ballId, difficulty, rallyRule });

    state.scores.left = 0;
    state.scores.right = 0;
    state.rallyCount = 0;
    state.bestRally = 0;
    state.lastTouchSide = null;
    state.lastPointWinner = null;
    state.serveSide = 'left';
    state.matchTime = 0;
    state.winner = null;
    state.winReason = null;
    state.paused = false;

    combo.reset();
    ai.reset();
    resetEntitiesForServe(phys, state.serveSide);
    resetAfk();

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
    return startMatch({
      mode: state.mode,
      winScore: state.winScore,
      rallyRule: state.rallyRule,
      difficulty: state.difficulty,
      leftCharId: state.leftCharId,
      rightCharId: state.rightCharId,
      arenaId: state.arenaId,
      ballId: state.ballId
    });
  }

  function resetPracticeBall() {
    if (state.mode !== 'practice') return;
    resetEntitiesForServe(phys, 'left');
    state.rallyCount = 0;
    state.lastTouchSide = null;
  }

  function fillPracticeCombo(side = 'left') {
    if (state.mode !== 'practice') return;
    combo.fillEnergyForPractice(side);
  }

  function setPaused(paused) {
    state.paused = Boolean(paused);
  }

  function returnToMenu() {
    state.phase = 'menu';
    state.paused = false;
    state.phaseTimer = 0;
    combo.reset();
    resetEntitiesForServe(phys, 'left');
    resetAfk();
  }

  function getCharForSide(side) {
    return getCharacterById(side === 'left' ? state.leftCharId : state.rightCharId);
  }

  function updateAfkForSide(side, player, input, dt, events) {
    const t = afkTracker[side];
    if (isValidControlActivity(player, input, t)) {
      t.timer = 0;
      t.warned = false;
      return false;
    }
    t.timer += dt;
    if (!t.warned && t.timer >= AFK_WARN_SECONDS) {
      t.warned = true;
      events.push({
        type: 'afk_warning',
        side,
        remaining: Math.max(0, AFK_FORFEIT_SECONDS - t.timer)
      });
    }
    if (t.timer >= AFK_FORFEIT_SECONDS) {
      const winnerSide = side === 'left' ? 'right' : 'left';
      state.phase = 'match_over';
      state.winner = winnerSide;
      state.winReason = 'afk';
      events.push({ type: 'afk_forfeit', loserSide: side, winnerSide });
      events.push({ type: 'match_over', winner: winnerSide, reason: 'afk' });
      return true;
    }
    return false;
  }

  function step(dt, p1Input = NEUTRAL_INPUT, p2Input = NEUTRAL_INPUT) {
    if (state.paused || state.phase === 'menu' || state.phase === 'match_over') {
      return { events: [], state };
    }

    state.matchTime += dt;
    combo.step(dt);

    const effectiveP2Input = state.mode === 'ai'
      ? ai.step(phys, dt, { canCombo: combo.canActivate('right') })
      : (state.mode === 'pvp' || state.mode === 'p2p')
        ? p2Input
        : (p2Input === NEUTRAL_INPUT ? ai.step(phys, dt, { canCombo: false }) : p2Input);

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
        afkTracker.left.lastX = phys.p1.x;
        afkTracker.right.lastX = phys.p2.x;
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
          state.winReason = 'score';
          events.push({ type: 'match_over', winner: state.winner, reason: 'score' });
        } else {
          resetEntitiesForServe(phys, state.serveSide);
          state.phase = 'serve_ready';
          state.phaseTimer = SERVE_READY_DURATION;
        }
      }
      return { events, state };
    }

    // Active play ('playing')
    const preEvents = [];
    if (p1Input.combo && combo.tryActivate('left')) {
      preEvents.push({
        type: 'combo_activate',
        playerId: 'left',
        combo: getCharForSide('left').combo,
        x: phys.p1.x,
        y: phys.p1.y
      });
    }
    if (effectiveP2Input.combo && combo.tryActivate('right')) {
      preEvents.push({
        type: 'combo_activate',
        playerId: 'right',
        combo: getCharForSide('right').combo,
        x: phys.p2.x,
        y: phys.p2.y
      });
    }

    const isPractice = state.mode === 'practice';
    const isContinuous = !isPractice && state.rallyRule === 'continuous';
    const physEvents = stepPhysics(phys, p1Input, effectiveP2Input, dt, {
      mode: isPractice ? 'practice' : 'match',
      allowScoring: !isPractice,
      continuous: isContinuous,
      freezeBall: false,
      consumeCombo(side) {
        if (combo.consumeChargeIfReady(side)) {
          return getCharForSide(side).combo;
        }
        return null;
      }
    });

    const events = preEvents.concat(physEvents);

    for (const ev of events) {
      if (ev.type === 'ball_hit') {
        state.rallyCount += 1;
        state.bestRally = Math.max(state.bestRally, state.rallyCount);
        state.lastTouchSide = ev.playerId;

        if (ev.validTouch) {
          const touchRes = combo.recordValidTouch(ev.playerId, state.matchTime);
          if (touchRes.justUnlocked) {
            events.push({ type: 'combo_ready', playerId: ev.playerId });
          }
        }
        // Successful hit also counts as active play for AFK
        if (afkTracker[ev.playerId]) {
          afkTracker[ev.playerId].timer = 0;
          afkTracker[ev.playerId].warned = false;
        }
      } else if (ev.type === 'ground_bounce' && isPractice) {
        state.rallyCount = 0;
      } else if (ev.type === 'ground_score' && !isPractice) {
        const winnerSide = ev.loserSide === 'left' ? 'right' : 'left';
        state.scores[winnerSide] += 1;
        state.lastPointWinner = winnerSide;
        state.serveSide = winnerSide;
        state.rallyCount = 0;
        ev.winnerSide = winnerSide;
        if (!isContinuous) {
          state.phase = 'point_scored';
          state.phaseTimer = POINT_CELEBRATION_DURATION;
        }
      } else if (ev.type === 'dead_ball_reset' && isContinuous) {
        resetEntitiesForServe(phys, state.serveSide);
        state.phase = 'serve_ready';
        state.phaseTimer = SERVE_READY_DURATION;
      }
    }

    if (isContinuous && state.phase === 'playing' && state.matchTime >= state.continuousDuration) {
      state.phase = 'match_over';
      if (state.scores.left > state.scores.right) {
        state.winner = 'left';
        state.winReason = 'time';
      } else if (state.scores.right > state.scores.left) {
        state.winner = 'right';
        state.winReason = 'time';
      } else {
        state.winner = 'draw';
        state.winReason = 'time_draw';
      }
      events.push({ type: 'match_over', winner: state.winner, reason: state.winReason });
    }

    // AFK check ONLY during active match play (disabled in Practice Mode)
    if (!isPractice && state.phase === 'playing') {
      const forfeitedLeft = updateAfkForSide('left', phys.p1, p1Input, dt, events);
      if (!forfeitedLeft && (state.mode === 'pvp' || state.mode === 'p2p')) {
        updateAfkForSide('right', phys.p2, effectiveP2Input, dt, events);
      }
    }
    syncAfkSnapshot();

    return { events, state };
  }

  return {
    state,
    setLoadout,
    startMatch,
    restartMatch,
    resetPracticeBall,
    fillPracticeCombo,
    setPaused,
    returnToMenu,
    step
  };
}
