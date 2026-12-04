import assert from 'node:assert/strict';
import {
  FIXED_DT,
  COURT_HALF_W,
  GROUND_Y,
  CEILING_Y,
  NET_HEIGHT,
  NET_TOP_R,
  PLAYER_R,
  BALL_R,
  BALL_MAX_SPEED,
  COMBO_MAX_ENERGY,
  AFK_WARN_SECONDS,
  AFK_FORFEIT_SECONDS,
  SERVE_READY_DURATION
} from '../js/config.js';
import { CHARACTERS, getCharacterById } from '../js/content/characters.js';
import { ARENAS, getArenaById } from '../js/content/arenas.js';
import { BALLS, getBallById } from '../js/content/balls.js';
import { createComboManager, applyComboShot } from '../js/engine/combo.js';
import { createPhysicsState, resetEntitiesForServe, stepPhysics } from '../js/engine/physics.js';
import { createAiController } from '../js/engine/ai.js';
import { createMatchController } from '../js/engine/match.js';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../js/engine/storage.js';

const NEUTRAL = { left: false, right: false, up: false, down: false, action: false, combo: false };

function runTest(name, fn) {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Content registry integrity: 20 characters (3 groups, 20 combos), 8 arenas, 8 balls
runTest('1. Content registry integrity (20 chars, 8 arenas, 8 balls)', () => {
  assert.equal(CHARACTERS.length, 20);
  const charIds = new Set(CHARACTERS.map((c) => c.id));
  const comboNames = new Set(CHARACTERS.map((c) => c.combo.name));
  const groups = new Set(CHARACTERS.map((c) => c.group));
  assert.equal(charIds.size, 20);
  assert.equal(comboNames.size, 20);
  assert.deepEqual([...groups].sort(), ['dino', 'elements', 'robocat']);

  assert.equal(ARENAS.length, 8);
  assert.equal(new Set(ARENAS.map((a) => a.id)).size, 8);

  assert.equal(BALLS.length, 8);
  assert.equal(new Set(BALLS.map((b) => b.id)).size, 8);
  assert.equal(getCharacterById('unknown').id, CHARACTERS[0].id);
  assert.equal(getArenaById('unknown').id, ARENAS[0].id);
  assert.equal(getBallById('unknown').id, BALLS[0].id);
});

// 2. Combo energy rules & all 20 bounded non-tunneling combo trajectories
runTest('2. Combo energy rules & 20 bounded non-tunneling trajectories', () => {
  const cm = createComboManager();
  assert.equal(cm.tryActivate('left'), false);

  // Rapid duplicate touch within COMBO_MIN_TOUCH_GAP must NOT double count
  const t1 = cm.recordValidTouch('left', 1.0);
  const tDup = cm.recordValidTouch('left', 1.05);
  assert.equal(t1.added, true);
  assert.equal(tDup.added, false);
  assert.equal(cm.energy.left, 1);
  assert.equal(cm.energy.right, 0);

  // Charge left to 9 (still locked), then 10 (unlocks)
  for (let i = 2; i <= 9; i++) {
    const res = cm.recordValidTouch('left', 1.0 + i * 0.5);
    assert.equal(res.justUnlocked, false);
    assert.equal(cm.canActivate('left'), false);
  }
  const unlockRes = cm.recordValidTouch('left', 1.0 + 10 * 0.5);
  assert.equal(unlockRes.justUnlocked, true);
  assert.equal(cm.energy.left, COMBO_MAX_ENERGY);
  assert.equal(cm.canActivate('left'), true);
  assert.equal(cm.canActivate('right'), false);

  // Activation resets energy to 0 and arms charge
  assert.equal(cm.tryActivate('left'), true);
  assert.equal(cm.energy.left, 0);
  assert.equal(cm.isCharged('left'), true);
  assert.equal(cm.consumeChargeIfReady('left'), true);
  assert.equal(cm.consumeChargeIfReady('left'), false);

  // Verify ground/net hits do NOT award combo energy in match controller
  const match = createMatchController();
  match.startMatch({ mode: 'pvp', winScore: 5 });
  for (let i = 0; i < Math.ceil((SERVE_READY_DURATION + 0.05) / FIXED_DT); i++) {
    match.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  // Drop ball on ground -> zero combo energy awarded
  for (let i = 0; i < Math.ceil(1.2 / FIXED_DT); i++) {
    match.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  assert.equal(match.state.comboEnergy.left, 0);
  assert.equal(match.state.comboEnergy.right, 0);

  // Test all 20 combos launch legally bounded & non-tunneling
  const capY = NET_HEIGHT - NET_TOP_R;
  for (const ch of CHARACTERS) {
    const phys = createPhysicsState();
    resetEntitiesForServe(phys, 'left');
    phys.p1.x = -3.0;
    phys.p1.y = GROUND_Y + PLAYER_R + 1.2;
    phys.p1.onGround = false;
    phys.ball.x = -2.3;
    phys.ball.y = phys.p1.y + 0.5;
    applyComboShot(phys.p1, phys.ball, ch.combo);
    assert.ok(Math.hypot(phys.ball.vx, phys.ball.vy) <= BALL_MAX_SPEED + 1e-6);

    let prevX = phys.ball.x;
    let prevY = phys.ball.y;
    for (let t = 0; t < 180; t++) {
      stepPhysics(phys, NEUTRAL, NEUTRAL, FIXED_DT, { mode: 'practice', allowScoring: false });
      assert.ok(Math.abs(phys.ball.x) <= COURT_HALF_W - BALL_R + 1e-3);
      assert.ok(phys.ball.y >= GROUND_Y + BALL_R - 1e-3);
      assert.ok(phys.ball.y <= CEILING_Y - BALL_R + 1e-3);
      if ((prevX < -0.2 && phys.ball.x > 0.2) || (prevX > 0.2 && phys.ball.x < -0.2)) {
        assert.ok(Math.min(prevY, phys.ball.y) >= capY - 0.05);
      }
      prevX = phys.ball.x;
      prevY = phys.ball.y;
    }
  }
});

// 3. Fair 3-tier AI (easy, normal, hard)
runTest('3. Fair 3-tier AI (easy, normal, hard)', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const ai = createAiController(diff);
    assert.equal(ai.getDifficulty(), diff);

    const match = createMatchController();
    match.startMatch({ mode: 'ai', difficulty: diff, winScore: 5 });
    const snapshotBefore = { ...match.state.phys.ball };
    const out = ai.step(match.state.phys, FIXED_DT, { canCombo: false });
    // Outputs only legal boolean controls and never mutates ball state
    for (const k of ['left', 'right', 'up', 'down', 'action', 'combo']) {
      assert.equal(typeof out[k], 'boolean');
    }
    assert.equal(match.state.phys.ball.x, snapshotBefore.x);
    assert.equal(match.state.phys.ball.y, snapshotBefore.y);

    // Run 4s of AI match cleanly without crashing
    for (let t = 0; t < Math.ceil(4.0 / FIXED_DT); t++) {
      match.step(FIXED_DT, { ...NEUTRAL, right: t < 40, up: t === 35 }, NEUTRAL);
    }
  }
});

// 4. AFK 10s system (7s warning, 10s forfeit, reset on valid input, pause/practice exempt, PvP independent)
runTest('4. AFK 10s system & Pause/Practice exemptions', () => {
  const m = createMatchController();
  m.startMatch({ mode: 'ai', difficulty: 'normal', winScore: 5 });

  // During serve_ready, AFK timer must NOT advance
  for (let i = 0; i < Math.ceil((SERVE_READY_DURATION - 0.05) / FIXED_DT); i++) {
    m.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  assert.equal(m.state.afk.left.timer, 0);

  // Advance to playing, keep ball aloft so point doesn't end while testing AFK
  for (let i = 0; i < 15; i++) m.step(FIXED_DT, NEUTRAL, NEUTRAL);
  assert.equal(m.state.phase, 'playing');

  let warned = false;
  let forfeited = false;
  for (let t = 0; t < Math.ceil((AFK_FORFEIT_SECONDS + 0.5) / FIXED_DT); t++) {
    // Keep ball safely above reach so match stays continuously in 'playing'
    m.state.phys.ball.x = 2.0;
    m.state.phys.ball.y = 8.0;
    m.state.phys.ball.vx = 0;
    m.state.phys.ball.vy = 0;
    const { events } = m.step(FIXED_DT, NEUTRAL, NEUTRAL);
    if (events.some((e) => e.type === 'afk_warning' && e.side === 'left')) warned = true;
    if (events.some((e) => e.type === 'afk_forfeit' && e.loserSide === 'left')) {
      forfeited = true;
      break;
    }
  }
  assert.ok(warned, 'Expected afk_warning at >= 7s');
  assert.ok(forfeited, 'Expected afk_forfeit at >= 10s');
  assert.equal(m.state.phase, 'match_over');
  assert.equal(m.state.winner, 'right');
  assert.equal(m.state.winReason, 'afk');

  // Verify valid input resets AFK timer and Pause/Practice do NOT accumulate AFK
  const mReset = createMatchController();
  mReset.startMatch({ mode: 'pvp', winScore: 5 });
  for (let i = 0; i < Math.ceil((SERVE_READY_DURATION + 0.05) / FIXED_DT); i++) {
    mReset.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  for (let t = 0; t < Math.ceil((AFK_WARN_SECONDS + 0.2) / FIXED_DT); t++) {
    mReset.state.phys.ball.x = 2.0;
    mReset.state.phys.ball.y = 8.0;
    mReset.state.phys.ball.vx = 0;
    mReset.state.phys.ball.vy = 0;
    mReset.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  assert.equal(mReset.state.afk.left.warned, true);
  assert.equal(mReset.state.afk.right.warned, true);

  // Pause must freeze AFK timers completely
  const frozenLeftTimer = mReset.state.afk.left.timer;
  mReset.setPaused(true);
  for (let t = 0; t < Math.ceil(5.0 / FIXED_DT); t++) {
    mReset.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  assert.equal(mReset.state.afk.left.timer, frozenLeftTimer);
  assert.equal(mReset.state.phase, 'playing');
  mReset.setPaused(false);

  // Left presses jump -> ONLY left resets; right stays warned!
  mReset.step(FIXED_DT, { ...NEUTRAL, up: true }, NEUTRAL);
  assert.equal(mReset.state.afk.left.warned, false);
  assert.equal(mReset.state.afk.left.timer, 0);
  assert.equal(mReset.state.afk.right.warned, true);

  // Practice mode never triggers AFK
  const prac = createMatchController();
  prac.startMatch({ mode: 'practice' });
  for (let t = 0; t < Math.ceil(12.0 / FIXED_DT); t++) {
    prac.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }
  assert.equal(prac.state.phase, 'playing');
  assert.equal(prac.state.afk.left.timer, 0);
});

// 5. Storage persistence & fault tolerance
runTest('5. Storage persistence, corrupted JSON & invalid ID sanitization', () => {
  const mem = new Map();
  const mockStorage = {
    getItem(k) { return mem.has(k) ? mem.get(k) : null; },
    setItem(k, v) { mem.set(k, String(v)); }
  };

  const saved = saveSettings({
    mode: 'pvp',
    difficulty: 'hard',
    winScore: 15,
    leftCharId: 'mona',
    rightCharId: 'rex',
    arenaId: 'space',
    ballId: 'rainbow',
    bgmEnabled: false,
    bgmVolume: 0.2,
    graphicsQuality: 'low',
    touchHandedness: 'left'
  }, mockStorage);

  const loaded = loadSettings(mockStorage);
  assert.deepEqual(loaded, saved);
  assert.equal(loaded.leftCharId, 'mona');
  assert.equal(loaded.arenaId, 'space');
  assert.equal(loaded.graphicsQuality, 'low');

  // Corrupted JSON fallback
  mockStorage.setItem('arcade_volleyball_v1_settings', '{not-valid-json');
  assert.deepEqual(loadSettings(mockStorage), DEFAULT_SETTINGS);

  // Invalid values sanitized safely
  mockStorage.setItem('arcade_volleyball_v1_settings', JSON.stringify({
    mode: 'hack',
    winScore: 999,
    leftCharId: 'invalid_char',
    arenaId: 'bad_arena',
    ballId: 'bad_ball',
    bgmVolume: 50
  }));
  const sanitized = loadSettings(mockStorage);
  assert.equal(sanitized.mode, DEFAULT_SETTINGS.mode);
  assert.equal(sanitized.winScore, DEFAULT_SETTINGS.winScore);
  assert.equal(sanitized.leftCharId, DEFAULT_SETTINGS.leftCharId);
  assert.equal(sanitized.arenaId, DEFAULT_SETTINGS.arenaId);
  assert.equal(sanitized.ballId, DEFAULT_SETTINGS.ballId);
  assert.equal(sanitized.bgmVolume, 1.0);
});

console.log('ALL 5 FULL-FEATURE VOLLEYBALL TEST SUITES PASSED.');
