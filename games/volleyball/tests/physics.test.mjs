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
  HIT_COOLDOWN,
  SERVE_READY_DURATION,
  POINT_CELEBRATION_DURATION
} from '../js/config.js';
import {
  createPhysicsState,
  resetEntitiesForServe,
  stepPhysics
} from '../js/engine/physics.js';
import { createMatchController } from '../js/engine/match.js';

const NEUTRAL = { left: false, right: false, up: false, down: false, action: false };

function runTest(name, fn) {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Fixed-timestep invariance (30Hz vs 60Hz vs 144Hz accumulator over 2.0s)
runTest('1. Fixed-timestep invariance (30Hz vs 60Hz vs 144Hz)', () => {
  function simulateWithHz(hz) {
    const phys = createPhysicsState();
    resetEntitiesForServe(phys, 'left');
    const frameDt = 1 / hz;
    let acc = 0;
    let ticks = 0;
    const totalFrames = hz * 2;
    for (let f = 0; f < totalFrames; f++) {
      acc += frameDt;
      while (acc >= FIXED_DT - 1e-12) {
        const moveRight = ticks < 60;
        const jump = ticks >= 35 && ticks <= 40;
        stepPhysics(
          phys,
          { left: false, right: moveRight, up: jump, down: false, action: ticks === 55 },
          NEUTRAL,
          FIXED_DT,
          { mode: 'practice', allowScoring: false }
        );
        acc -= FIXED_DT;
        ticks += 1;
      }
    }
    return { ball: phys.ball, p1: phys.p1, ticks };
  }

  const r30 = simulateWithHz(30);
  const r60 = simulateWithHz(60);
  const r144 = simulateWithHz(144);

  assert.equal(r30.ticks, 240);
  assert.equal(r60.ticks, 240);
  assert.equal(r144.ticks, 240);

  assert.ok(Math.abs(r30.ball.x - r60.ball.x) < 1e-9);
  assert.ok(Math.abs(r30.ball.y - r60.ball.y) < 1e-9);
  assert.ok(Math.abs(r30.ball.vx - r60.ball.vx) < 1e-9);
  assert.ok(Math.abs(r30.ball.vy - r60.ball.vy) < 1e-9);

  assert.ok(Math.abs(r60.ball.x - r144.ball.x) < 1e-9);
  assert.ok(Math.abs(r60.ball.y - r144.ball.y) < 1e-9);
  assert.ok(Math.abs(r60.ball.vx - r144.ball.vx) < 1e-9);
  assert.ok(Math.abs(r60.ball.vy - r144.ball.vy) < 1e-9);
});

// 2. High-speed swept collision (no tunneling across 220 scenarios)
runTest('2. High-speed swept collision (no tunneling across 220 scenarios)', () => {
  const capY = NET_HEIGHT - NET_TOP_R;
  for (let i = 0; i < 220; i++) {
    const phys = createPhysicsState();
    resetEntitiesForServe(phys, 'left');
    // Aim across net below net top, at net top, into walls, ceiling, ground, and player
    const angle = (i / 220) * Math.PI * 2;
    const startLeft = (i % 2 === 0);
    phys.ball.x = startLeft ? -2.2 : 2.2;
    phys.ball.y = 1.0 + (i % 6) * 0.9;
    phys.ball.vx = Math.cos(angle) * BALL_MAX_SPEED;
    phys.ball.vy = Math.sin(angle) * BALL_MAX_SPEED;

    let prevX = phys.ball.x;
    let prevY = phys.ball.y;

    for (let t = 0; t < 180; t++) {
      stepPhysics(phys, NEUTRAL, NEUTRAL, FIXED_DT, { mode: 'practice', allowScoring: false });
      const b = phys.ball;

      assert.ok(Math.abs(b.x) <= COURT_HALF_W - BALL_R + 1e-3, `Wall tunnel x=${b.x}`);
      assert.ok(b.y >= GROUND_Y + BALL_R - 1e-3, `Ground tunnel y=${b.y}`);
      assert.ok(b.y <= CEILING_Y - BALL_R + 1e-3, `Ceiling tunnel y=${b.y}`);

      // Verify ball never jumped from x < 0 to x > 0 while below net stem top
      if ((prevX < -0.2 && b.x > 0.2) || (prevX > 0.2 && b.x < -0.2)) {
        const minY = Math.min(prevY, b.y);
        assert.ok(minY >= capY - 0.05, `Net tunnel detected: prev=(${prevX},${prevY}) -> curr=(${b.x},${b.y})`);
      }

      prevX = b.x;
      prevY = b.y;
    }
  }
});

// 3. No double-hit spam (hit cooldown & single hit per physical contact)
runTest('3. No double-hit spam on player contact', () => {
  const phys = createPhysicsState();
  resetEntitiesForServe(phys, 'left');
  phys.ball.x = phys.p1.x;
  phys.ball.y = phys.p1.y + PLAYER_R + BALL_R + 0.08;
  phys.ball.vx = 0;
  phys.ball.vy = -8.0;

  let hitCount = 0;
  let lastHitTick = -999;
  const minCooldownTicks = Math.floor(HIT_COOLDOWN / FIXED_DT) - 1;

  for (let tick = 0; tick < 60; tick++) {
    const events = stepPhysics(phys, NEUTRAL, NEUTRAL, FIXED_DT, { mode: 'practice', allowScoring: false });
    for (const ev of events) {
      if (ev.type === 'ball_hit' && ev.playerId === 'left') {
        hitCount += 1;
        if (lastHitTick >= 0) {
          assert.ok(tick - lastHitTick >= minCooldownTicks, `Double hit too soon: ${tick - lastHitTick} ticks`);
        }
        lastHitTick = tick;
      }
    }
  }
  assert.equal(hitCount, 1, `Expected 1 clean hit in 0.5s bounce, got ${hitCount}`);
});

// 4. Deterministic directional strike control
runTest('4. Deterministic directional strike control & bit-identical replay', () => {
  function runShot(input) {
    const phys = createPhysicsState();
    resetEntitiesForServe(phys, 'left');
    // Put P1 mid-air close to ball
    phys.p1.x = -3.0;
    phys.p1.y = GROUND_Y + PLAYER_R + 1.4;
    phys.p1.onGround = false;
    phys.p1.vy = 0;
    phys.ball.x = -2.4;
    phys.ball.y = phys.p1.y + 0.6;
    phys.ball.vx = 0;
    phys.ball.vy = -1.0;

    let hitEvent = null;
    for (let t = 0; t < 20; t++) {
      const events = stepPhysics(phys, input, NEUTRAL, FIXED_DT, { mode: 'match', allowScoring: true });
      const found = events.find((e) => e.type === 'ball_hit');
      if (found) {
        hitEvent = { vx: phys.ball.vx, vy: phys.ball.vy, ev: found };
        break;
      }
    }
    assert.ok(hitEvent, 'Expected ball_hit event');
    return hitEvent;
  }

  const downSpike1 = runShot({ left: false, right: true, up: false, down: true, action: true });
  const downSpike2 = runShot({ left: false, right: true, up: false, down: true, action: true });
  const highLob = runShot({ left: false, right: false, up: true, down: false, action: true });
  const neutralHit = runShot(NEUTRAL);

  // Bit-identical determinism
  assert.equal(downSpike1.vx, downSpike2.vx);
  assert.equal(downSpike1.vy, downSpike2.vy);

  // Downward spike has lower vy and higher forward vx than high lob and neutral hit
  assert.ok(downSpike1.vy < highLob.vy, `Expected downSpike.vy (${downSpike1.vy}) < highLob.vy (${highLob.vy})`);
  assert.ok(downSpike1.vx > highLob.vx, `Expected downSpike.vx (${downSpike1.vx}) > highLob.vx (${highLob.vx})`);
  assert.ok(downSpike1.vy < neutralHit.vy, `Expected downSpike.vy (${downSpike1.vy}) < neutralHit.vy (${neutralHit.vy})`);
  assert.ok(downSpike1.vx > neutralHit.vx, `Expected downSpike.vx (${downSpike1.vx}) > neutralHit.vx (${neutralHit.vx})`);
});

// 5. Anti-stuck recovery (ball resting dead-center atop net)
runTest('5. Anti-stuck recovery on net top', () => {
  const phys = createPhysicsState();
  resetEntitiesForServe(phys, 'left');
  phys.ball.x = 0;
  phys.ball.y = NET_HEIGHT + BALL_R;
  phys.ball.vx = 0;
  phys.ball.vy = 0;

  for (let t = 0; t < Math.ceil(1.5 / FIXED_DT); t++) {
    stepPhysics(phys, NEUTRAL, NEUTRAL, FIXED_DT, { mode: 'practice', allowScoring: false });
  }

  const speed = Math.hypot(phys.ball.vx, phys.ball.vy);
  assert.ok(
    Math.abs(phys.ball.x) > 0.4 || speed > 1.0,
    `Ball remained stuck at x=${phys.ball.x}, speed=${speed}`
  );
});

// 6. Match scoring (5 / 10 / 15), Pause freeze, and Practice Mode
runTest('6. Match scoring (5/10/15), Pause freeze, and Practice Mode', () => {
  // 6a. Scoring targets 5, 10, 15
  for (const target of [5, 10, 15]) {
    const match = createMatchController();
    match.startMatch({ mode: 'pvp', winScore: target });
    assert.equal(match.state.phase, 'serve_ready');

    // Step through serve_ready
    const readyTicks = Math.ceil((SERVE_READY_DURATION + 0.05) / FIXED_DT);
    for (let i = 0; i < readyTicks; i++) {
      match.step(FIXED_DT, NEUTRAL, NEUTRAL);
    }
    assert.equal(match.state.phase, 'playing');

    for (let pt = 1; pt <= target; pt++) {
      // Force ball onto right court floor so left player scores
      match.state.phys.ball.x = 3.5;
      match.state.phys.ball.y = GROUND_Y + BALL_R + 0.05;
      match.state.phys.ball.vx = 0;
      match.state.phys.ball.vy = -12;

      let scored = false;
      for (let t = 0; t < 30; t++) {
        const { events } = match.step(FIXED_DT, NEUTRAL, NEUTRAL);
        if (events.some((e) => e.type === 'ground_score')) {
          scored = true;
          break;
        }
      }
      assert.ok(scored, `Point ${pt}/${target} should trigger ground_score`);
      assert.equal(match.state.scores.left, pt);
      assert.equal(match.state.phase, 'point_scored');

      // Advance past point_scored celebration
      const waitTicks = Math.ceil((POINT_CELEBRATION_DURATION + SERVE_READY_DURATION + 0.1) / FIXED_DT);
      for (let i = 0; i < waitTicks; i++) {
        match.step(FIXED_DT, NEUTRAL, NEUTRAL);
      }
    }

    assert.equal(match.state.phase, 'match_over');
    assert.equal(match.state.winner, 'left');
  }

  // 6b. Pause freeze
  const matchPause = createMatchController();
  matchPause.startMatch({ mode: 'pvp', winScore: 5 });
  for (let i = 0; i < 80; i++) matchPause.step(FIXED_DT, NEUTRAL, NEUTRAL);
  matchPause.setPaused(true);
  const snapX = matchPause.state.phys.ball.x;
  const snapY = matchPause.state.phys.ball.y;
  const snapP1 = matchPause.state.phys.p1.x;
  for (let i = 0; i < 120; i++) {
    matchPause.step(FIXED_DT, { left: false, right: true, up: true, down: false, action: true }, NEUTRAL);
  }
  assert.equal(matchPause.state.phys.ball.x, snapX);
  assert.equal(matchPause.state.phys.ball.y, snapY);
  assert.equal(matchPause.state.phys.p1.x, snapP1);

  // 6c. Practice Mode bounces ball off ground continuously without ending match
  const practice = createMatchController();
  practice.startMatch({ mode: 'practice' });
  assert.equal(practice.state.phase, 'playing');
  // Move P1 aside for 0.6s so ball hits open sand instead of bouncing on stationary P1's head
  let groundBounces = 0;
  for (let i = 0; i < Math.ceil(4.0 / FIXED_DT); i++) {
    const moveAside = i < 80 ? { left: true, right: false, up: false, down: false, action: false } : NEUTRAL;
    const { events } = practice.step(FIXED_DT, moveAside, NEUTRAL);
    groundBounces += events.filter((e) => e.type === 'ground_bounce').length;
  }
  assert.ok(groundBounces >= 2, `Expected >=2 ground_bounce events in Practice Mode, got ${groundBounces}`);
  assert.equal(practice.state.phase, 'playing');
  assert.equal(practice.state.scores.left, 0);
  assert.equal(practice.state.scores.right, 0);
});

console.log('ALL 6 PHYSICS & MATCH TEST SUITES PASSED.');
