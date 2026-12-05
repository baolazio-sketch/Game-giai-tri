import assert from 'node:assert/strict';
import { FIXED_DT, SERVE_READY_DURATION } from '../js/config.js';
import { createGuestInputSender, createHostInputReceiver } from '../js/engine/netSync.js';
import { createOnlineManager } from '../js/engine/online.js';
import { createMatchController } from '../js/engine/match.js';

function runTest(name, fn) {
  return Promise.resolve(fn()).then(() => {
    console.log(`PASS: ${name}`);
  });
}

const NEUTRAL = { left: false, right: false, up: false, down: false, action: false, combo: false };

function createInMemoryMqttTransport() {
  const retained = new Map();
  const subscribers = [];

  return function connectTransport(_url, subTopics, handlers) {
    const subSet = new Set(Array.isArray(subTopics) ? subTopics : [subTopics]);
    let open = true;
    const entry = { subSet, handlers, isOpen: () => open };
    subscribers.push(entry);

    // Deliver retained messages on subscribe
    for (const [topic, payloadStr] of retained.entries()) {
      if (subSet.has(topic) && payloadStr) {
        try {
          handlers.onMessage?.(JSON.parse(payloadStr), topic);
        } catch (_) {}
      }
    }

    return Promise.resolve({
      publish(topic, obj, retain = false) {
        if (!open) return;
        const payloadStr = JSON.stringify(obj);
        if (retain) retained.set(topic, payloadStr);
        for (const sub of [...subscribers]) {
          if (sub.isOpen() && sub.subSet.has(topic)) {
            sub.handlers.onMessage?.(JSON.parse(payloadStr), topic);
          }
        }
      },
      clearRetained(topic) {
        retained.delete(topic);
      },
      isOpen() {
        return open;
      },
      close() {
        open = false;
      }
    });
  };
}

// 1. 12 coalesced press-and-release taps in a single packet (mask = 0) -> Host receives all 12
await runTest('1. 12 press-release taps coalesced into 1 packet (m=0) -> Host receives all 12', () => {
  const sender = createGuestInputSender();
  const receiver = createHostInputReceiver();

  let lastPacket = null;
  for (let i = 0; i < 12; i++) {
    const pressPkt = sender.sample({ ...NEUTRAL, up: true, action: true, combo: true });
    assert.ok(pressPkt);
    const releasePkt = sender.sample({ ...NEUTRAL });
    assert.ok(releasePkt);
    lastPacket = releasePkt;
  }

  // Only the final released packet arrives at Host (simulating 11 dropped/coalesced intermediate bursts)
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

  assert.equal(upEdges, 12, 'Host must receive all 12 jump presses');
  assert.equal(actionEdges, 12, 'Host must receive all 12 action presses');
  assert.equal(comboEdges, 12, 'Host must receive all 12 combo presses');
});

// 2. End-to-end via createOnlineManager + MatchController: 12 coalesced jumps execute 12 jumps on Host
await runTest('2. OnlineManager + MatchController: 12 coalesced guest jumps over MQTT execute 12 jump events on Host', async () => {
  const connectTransport = createInMemoryMqttTransport();
  const hostReceiver = createHostInputReceiver();
  const guestSender = createGuestInputSender();

  let hostJoinResolved;
  const hostJoined = new Promise((r) => { hostJoinResolved = r; });

  const host = createOnlineManager({
    onPeerJoined: () => hostJoinResolved(),
    onGuestInput: (inp) => hostReceiver.receive(inp)
  }, { connectTransport });

  const guest = createOnlineManager({}, { connectTransport });

  await host.createRoom({ mode: 'p2p', arenaId: 'beach', ballId: 'cartoon', leftCharId: 'sparky', rightCharId: 'blaze' });
  const roomCode = host.getState().roomCode;
  await guest.joinRoom(roomCode, 'blaze', 'p2p', 0);
  await hostJoined;

  const match = createMatchController();
  match.startMatch({ mode: 'p2p', winScore: 5 });
  // Advance past serve_ready
  for (let i = 0; i < Math.ceil((SERVE_READY_DURATION + 0.05) / FIXED_DT); i++) {
    match.step(FIXED_DT, NEUTRAL, NEUTRAL);
  }

  // Guest performs 12 quick press/releases, only the final coalesced packet (m=0, j=12) is sent
  let coalesced = null;
  for (let i = 0; i < 12; i++) {
    guestSender.sample({ ...NEUTRAL, up: true, action: true });
    coalesced = guestSender.sample({ ...NEUTRAL });
  }
  assert.equal(coalesced.m, 0);
  assert.equal(coalesced.j, 12);
  guest.sendGuestInput(coalesced);

  let hostJumpEvents = 0;
  let hostActionEdges = 0;
  let prevAction = false;
  for (let tick = 0; tick < 30; tick++) {
    const guestInput = hostReceiver.consumeTick();
    if (guestInput.action && !prevAction) hostActionEdges += 1;
    prevAction = guestInput.action;

    // Keep right player grounded between pulses so every jump edge produces a real physics jump event
    match.state.phys.p2.y = 0.72;
    match.state.phys.p2.vy = 0;
    match.state.phys.p2.onGround = true;

    const { events } = match.step(FIXED_DT, NEUTRAL, guestInput);
    hostJumpEvents += events.filter((e) => e.type === 'jump' && e.playerId === 'right').length;
  }

  assert.equal(hostJumpEvents, 12, 'Host physics must execute all 12 guest jumps');
  assert.equal(hostActionEdges, 12, 'Host must observe all 12 guest action edges');

  guest.cleanup(false);
  host.cleanup(false);
});

// 3. Stale/out-of-order seq packets are dropped and reset() works cleanly
await runTest('3. Out-of-order seq packets ignored & reset clears counters', () => {
  const sender = createGuestInputSender();
  const receiver = createHostInputReceiver();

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
