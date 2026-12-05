import assert from 'node:assert/strict';
import { FIXED_DT, SERVE_READY_DURATION } from '../js/config.js';
import { createInputSender, createInputReceiver } from '../js/engine/netSync.js';
import { createMatchController } from '../js/engine/match.js';

function runTest(name, fn) {
  fn();
  console.log(`PASS: ${name}`);
}

const NEUTRAL = { left: false, right: false, up: false, down: false, action: false, combo: false };

// 1. 12 coalesced press-and-release taps in a single packet (m=0) -> receiver recovers all 12
runTest('1. 12 press-release taps coalesced into 1 packet (m=0) -> receiver produces all 12 edges', () => {
  const sender = createInputSender();
  const receiver = createInputReceiver();

  let lastPacket = null;
  for (let i = 0; i < 12; i++) {
    const pressPkt = sender.sample({ ...NEUTRAL, up: true, action: true, combo: true });
    assert.ok(pressPkt);
    const releasePkt = sender.sample({ ...NEUTRAL });
    assert.ok(releasePkt);
    lastPacket = releasePkt;
  }

  assert.equal(lastPacket.m, 0, 'Final coalesced packet must have released mask m=0');
  assert.equal(lastPacket.j, 12);
  assert.equal(lastPacket.a, 12);
  assert.equal(lastPacket.c, 12);

  receiver.receive(lastPacket);

  let upEdges = 0;
  let actionEdges = 0;
  let comboEdges = 0;
  let prev = { ...NEUTRAL };

  for (let tick = 0; tick < 30; tick++) {
    const cur = receiver.consumeTick();
    if (cur.up && !prev.up) upEdges += 1;
    if (cur.action && !prev.action) actionEdges += 1;
    if (cur.combo && !prev.combo) comboEdges += 1;
    prev = cur;
  }

  assert.equal(upEdges, 12, 'Receiver must replay all 12 jump presses');
  assert.equal(actionEdges, 12, 'Receiver must replay all 12 action presses');
  assert.equal(comboEdges, 12, 'Receiver must replay all 12 combo presses');
});

// 2. Receiver feeding MatchController executes all 12 coalesced jumps in server physics
runTest('2. Coalesced guest input packet fed into MatchController executes all 12 jump events', () => {
  const sender = createInputSender();
  const receiver = createInputReceiver();
  const match = createMatchController();
  match.startMatch({ mode: 'p2p', winScore: 5 });

  for (let i = 0; i < Math.ceil((SERVE_READY_DURATION + 0.05) / FIXED_DT); i++) {
    match.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }

  let coalesced = null;
  for (let i = 0; i < 12; i++) {
    sender.sample({ ...NEUTRAL, up: true, action: true });
    coalesced = sender.sample({ ...NEUTRAL });
  }
  assert.equal(coalesced.m, 0);
  assert.equal(coalesced.j, 12);
  receiver.receive(coalesced);

  let jumpEvents = 0;
  let actionEdges = 0;
  let prevAction = false;
  for (let tick = 0; tick < 30; tick++) {
    const guestInput = receiver.consumeTick();
    if (guestInput.action && !prevAction) actionEdges += 1;
    prevAction = guestInput.action;

    match.state.phys.p2.y = 0.72;
    match.state.phys.p2.vy = 0;
    match.state.phys.p2.onGround = true;

    const { events } = match.step(FIXED_DT, NEUTRAL, guestInput);
    jumpEvents += events.filter((e) => e.type === 'jump' && e.playerId === 'right').length;
  }

  assert.equal(jumpEvents, 12, 'Server MatchController must execute all 12 guest jumps');
  assert.equal(actionEdges, 12, 'Server must observe all 12 guest action edges');
});

// 3. Stale/out-of-order seq packets ignored & reset clears counters
runTest('3. Out-of-order seq packets ignored & reset clears counters', () => {
  const sender = createInputSender();
  const receiver = createInputReceiver();

  const p1 = sender.sample({ ...NEUTRAL, up: true });
  const p2 = sender.sample({ ...NEUTRAL });
  receiver.receive(p2);
  receiver.receive(p1); // stale out-of-order seq=1 after seq=2

  let upEdges = 0;
  let prevUp = false;
  for (let i = 0; i < 5; i++) {
    const cur = receiver.consumeTick();
    if (cur.up && !prevUp) upEdges += 1;
    prevUp = cur.up;
  }
  assert.equal(upEdges, 1, 'Stale packet must not double-count jump');

  sender.reset();
  receiver.reset();
  const fresh = sender.sample({ ...NEUTRAL, up: true });
  assert.equal(fresh.j, 1);
  assert.equal(fresh.seq, 1);
});

console.log('ALL 3 ONLINE INPUT SYNC TEST SUITES PASSED.');
