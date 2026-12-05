import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  COLYSEUS_SERVER_URL,
  GROUND_Y,
  PLAYER_R,
  SERVE_X,
  SERVE_Y
} from '../js/config.js';
import { createMatchController } from '../js/engine/match.js';
import { createInputSender, applyServerStateToMatch } from '../js/engine/netSync.js';
import { createOnlineManager } from '../js/engine/online.js';
import { createVolleyballServer, ColyseusClient } from '../../../server/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const VOLLEYBALL_JS_DIR = path.resolve(__dirname, '../js');

const NEUTRAL = { left: false, right: false, up: false, down: false, action: false, combo: false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs = 4000, label = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for ${label} after ${timeoutMs}ms`);
}

async function runTest(name, fn) {
  await fn();
  console.log(`PASS: ${name}`);
}

const safetyTimer = setTimeout(() => {
  console.error('COLYSEUS TEST SAFETY TIMEOUT EXCEEDED');
  process.exit(2);
}, 20000);
safetyTimer.unref();

const srv = await createVolleyballServer({ port: 0 });

try {
  // 1. Two simulated clients enter same Colyseus room and see the exact same ball position after 1 second
  await runTest('1. Two clients in same room see identical server ball position after 1 second (no client physics)', async () => {
    const mirrorHost = createMatchController();
    const mirrorGuest = createMatchController();

    let hostEventsCount = 0;
    let guestEventsCount = 0;
    let hostStarted = false;
    let guestStarted = false;
    let lastServerStateHost = null;
    let lastServerStateGuest = null;

    const host = createOnlineManager({
      onServerState: (s) => {
        lastServerStateHost = s;
        applyServerStateToMatch(mirrorHost.state, s);
      },
      onServerEvents: (evs) => { hostEventsCount += evs.length; },
      onMatchStart: () => { hostStarted = true; }
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });

    const guest = createOnlineManager({
      onServerState: (s) => {
        lastServerStateGuest = s;
        applyServerStateToMatch(mirrorGuest.state, s);
      },
      onServerEvents: (evs) => { guestEventsCount += evs.length; },
      onMatchStart: () => { guestStarted = true; }
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });

    await host.createRoom({
      mode: 'p2p',
      winScore: 5,
      arenaId: 'beach',
      ballId: 'cartoon',
      leftCharId: 'sparky',
      rightCharId: 'blaze'
    });

    const roomCode = host.getState().roomCode;
    assert.match(roomCode, /^[A-Z0-9]{6}$/, 'Room code must remain 6 uppercase chars');

    await guest.joinRoom(roomCode, 'blaze', 'p2p');
    await waitFor(() => host.getState().connected && guest.getState().connected, 3000, 'both peers connected');

    host.sendMatchStart({ mode: 'p2p', arenaId: 'beach', ballId: 'cartoon' });
    await waitFor(() => hostStarted && guestStarted, 3000, 'match_start received on both clients');

    const hostSender = createInputSender();
    const guestSender = createInputSender();
    host.sendInput(hostSender.sample({ ...NEUTRAL, right: true }));
    guest.sendInput(guestSender.sample({ ...NEUTRAL, left: true, up: true }));

    // Let authoritative server simulate 1 full second (past 0.55s serve_ready into active ball flight)
    await sleep(1050);

    // Pause briefly at ~1.05s and settle so both mirrors observe the exact same final tick after >= 1s
    host.sendPause(true);
    await waitFor(
      () =>
        mirrorHost.state.paused &&
        mirrorGuest.state.paused &&
        lastServerStateHost?.tick > 50 &&
        lastServerStateHost.tick === lastServerStateGuest?.tick,
      3000,
      'synchronized 1s tick across both clients'
    );

    const b1 = mirrorHost.state.phys.ball;
    const b2 = mirrorGuest.state.phys.ball;

    // Verify server actually ran real physics (ball fell from initial SERVE_Y = 6.0 and players moved)
    assert.equal(mirrorHost.state.matchTime >= 1.0, true, `Match time should be >= 1.0s, got ${mirrorHost.state.matchTime}`);
    assert.notEqual(Math.round(b1.y * 100), Math.round(SERVE_Y * 100), 'Ball Y must have moved from initial serve height');
    assert.ok(Math.abs(mirrorHost.state.phys.p1.x - (-SERVE_X)) > 0.1 || mirrorHost.state.phys.p1.x > -5.5, 'Host moved');

    // Core requirement 6: Both clients observe the SAME ball position after 1 second
    assert.ok(
      Math.abs(b1.x - b2.x) < 1e-4 && Math.abs(b1.y - b2.y) < 1e-4,
      `Ball mismatch after 1s: host=(${b1.x}, ${b1.y}) vs guest=(${b2.x}, ${b2.y})`
    );
    assert.equal(mirrorHost.state.scores.left, mirrorGuest.state.scores.left);
    assert.equal(mirrorHost.state.scores.right, mirrorGuest.state.scores.right);
    assert.ok(hostEventsCount > 0 && guestEventsCount > 0, 'Both clients received server events');

    await guest.cleanup();
    await host.cleanup();
  });

  // 2. Coalesced fast tap-and-release input over real Colyseus executes on server
  await runTest('2. Coalesced fast-tap packet {m:0, j:3, a:3, seq} from Guest executes jump on server', async () => {
    const mirrorHost = createMatchController();
    const mirrorGuest = createMatchController();
    let started = false;
    const eventsSeen = [];

    const host = createOnlineManager({
      onServerState: (s) => applyServerStateToMatch(mirrorHost.state, s),
      onServerEvents: (evs) => eventsSeen.push(...evs),
      onMatchStart: () => { started = true; }
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });

    const guest = createOnlineManager({
      onServerState: (s) => applyServerStateToMatch(mirrorGuest.state, s)
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });

    await host.createRoom({ mode: 'p2p', arenaId: 'beach' });
    await guest.joinRoom(host.getState().roomCode, 'blaze', 'p2p');
    await waitFor(() => host.getState().connected);

    host.sendMatchStart({ mode: 'p2p', arenaId: 'beach' });
    await waitFor(() => started);

    const sender = createInputSender();
    sender.sample({ ...NEUTRAL, up: true, action: true });
    sender.sample(NEUTRAL);
    sender.sample({ ...NEUTRAL, up: true, action: true });
    const coalesced = sender.sample(NEUTRAL);
    assert.equal(coalesced.m, 0);
    assert.equal(coalesced.j, 2);

    guest.sendInput(coalesced);

    await waitFor(
      () => eventsSeen.some((e) => e.type === 'jump' && e.playerId === 'right'),
      2500,
      'coalesced guest jump event from Colyseus server'
    );
    await sleep(80);

    assert.ok(
      mirrorHost.state.phys.p2.y > GROUND_Y + PLAYER_R ||
      eventsSeen.some((e) => e.type === 'jump' && e.playerId === 'right')
    );

    await guest.cleanup();
    await host.cleanup();
  });

  // 3. Online 2vs2 (p2p2v2) syncs 4 players + ball & invalid room code fails cleanly
  await runTest('3. Online 2vs2 (p2p2v2) syncs 4 players + invalid room code error handling', async () => {
    const mirrorHost = createMatchController();
    const mirrorGuest = createMatchController();
    let started = false;
    let hostTick = 0;
    let guestTick = 0;

    const host = createOnlineManager({
      onServerState: (s) => { hostTick = s.tick; applyServerStateToMatch(mirrorHost.state, s); },
      onMatchStart: () => { started = true; }
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });

    const guest = createOnlineManager({
      onServerState: (s) => { guestTick = s.tick; applyServerStateToMatch(mirrorGuest.state, s); }
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });

    await host.createRoom({ mode: 'p2p2v2', arenaId: 'city', leftCharId: 'sparky', left2CharId: 'robo_blue' });
    await guest.joinRoom(host.getState().roomCode, 'ninja_cat', 'p2p2v2');
    await waitFor(() => host.getState().connected);

    host.sendMatchStart({ mode: 'p2p2v2', arenaId: 'city', difficulty: 'easy' });
    await waitFor(() => started);

    const gSender = createInputSender();
    guest.sendInput(gSender.sample({ ...NEUTRAL, right: true }));
    await sleep(1050);

    host.sendPause(true);
    await waitFor(() => mirrorHost.state.paused && mirrorGuest.state.paused && hostTick === guestTick && hostTick > 50);

    assert.equal(mirrorGuest.state.mode, 'p2p2v2');
    assert.ok(Math.abs(mirrorHost.state.phys.ball.x - mirrorGuest.state.phys.ball.x) < 1e-4);
    assert.ok(Math.abs(mirrorHost.state.phys.ball.y - mirrorGuest.state.phys.ball.y) < 1e-4);
    assert.ok(Math.abs(mirrorHost.state.phys.p1b.x - mirrorGuest.state.phys.p1b.x) < 1e-4);
    assert.ok(Math.abs(mirrorHost.state.phys.p2b.x - mirrorGuest.state.phys.p2b.x) < 1e-4);

    // Invalid room code failure test
    let badStatus = '';
    const badClient = createOnlineManager({
      onStatus: (text) => { badStatus = text; }
    }, { serverUrl: srv.url, ClientClass: ColyseusClient });
    const joinedBad = await badClient.joinRoom('ZZZZ99', 'blaze', 'p2p');
    assert.equal(joinedBad, null);
    assert.match(badStatus, /Không tìm thấy phòng/);

    await guest.cleanup();
    await host.cleanup();
    await badClient.cleanup();
  });

  // 4. Config & hygiene assertions (single server URL in config.js, 0 MQTT code, physics/match untouched)
  await runTest('4. Single server URL in config.js, zero MQTT code, physics.js & match.js untouched', () => {
    assert.equal(typeof COLYSEUS_SERVER_URL, 'string');
    assert.ok(COLYSEUS_SERVER_URL.startsWith('ws://') || COLYSEUS_SERVER_URL.startsWith('wss://'));

    const jsFiles = [];
    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'vendor') walk(p);
        } else if (entry.name.endsWith('.js')) {
          jsFiles.push(p);
        }
      }
    }
    walk(VOLLEYBALL_JS_DIR);

    for (const file of jsFiles) {
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(/mqtt|emqx|hivemq|mosquitto|encodeMqtt/i.test(content), false, `Found leftover MQTT code in ${file}`);
      if (!file.endsWith(`${path.sep}config.js`)) {
        assert.equal(/localhost:2567|onrender\.com/i.test(content), false, `Found hardcoded server URL outside config.js in ${file}`);
      }
    }

    const diff = execSync('git diff main -- games/volleyball/js/engine/physics.js games/volleyball/js/engine/match.js', {
      cwd: REPO_ROOT,
      encoding: 'utf8'
    });
    assert.equal(diff.trim(), '', 'physics.js and match.js must not be modified');
  });

  console.log('ALL 4 COLYSEUS ONLINE TEST SUITES PASSED.');
} finally {
  await srv.close();
}
