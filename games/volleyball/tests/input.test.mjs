import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIXED_DT, COMBO_MAX_ENERGY, GROUND_Y, PLAYER_R } from '../js/config.js';
import { createInputManager, DEFAULT_INPUT_BUFFER_MS } from '../js/engine/input.js';
import { createMatchController } from '../js/engine/match.js';
import { syncActionButtonSpikeUi } from '../js/render/ui.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VOLLEYBALL_DIR = path.resolve(__dirname, '..');

function runTest(name, fn) {
  fn();
  console.log(`PASS: ${name}`);
}

class MockClassList {
  constructor(initial = []) {
    this.set = new Set(initial);
  }
  add(...names) {
    names.forEach((n) => this.set.add(n));
  }
  remove(...names) {
    names.forEach((n) => this.set.delete(n));
  }
  toggle(name, force) {
    if (force === undefined) {
      if (this.set.has(name)) {
        this.set.delete(name);
        return false;
      }
      this.set.add(name);
      return true;
    }
    if (force) {
      this.set.add(name);
      return true;
    }
    this.set.delete(name);
    return false;
  }
  contains(name) {
    return this.set.has(name);
  }
}

class MockEventTarget {
  constructor() {
    this.listeners = new Map();
    this.listenerOptions = [];
  }
  addEventListener(type, fn, opts) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    this.listenerOptions.push({ type, opts });
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  emit(type, event = {}) {
    const evt = {
      type,
      preventDefaultCalled: false,
      preventDefault() {
        this.preventDefaultCalled = true;
      },
      ...event
    };
    const handlers = this.listeners.get(type);
    if (handlers) {
      for (const fn of [...handlers]) {
        fn(evt);
      }
    }
    return evt;
  }
}

class MockElement extends MockEventTarget {
  constructor({ id = '', classes = [], dataset = {}, rect = null } = {}) {
    super();
    this.id = id;
    this.classList = new MockClassList(classes);
    this.dataset = { ...dataset };
    this.attributes = new Map();
    this.children = [];
    this.parent = null;
    this.disabled = false;
    this.textContent = '';
    this.offsetWidth = rect ? rect.width : 78;
    const props = new Map();
    this.style = {
      width: '0%',
      setProperty(k, v) { props.set(k, String(v)); },
      getPropertyValue(k) { return props.get(k) || ''; }
    };
    this._rect = rect || { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  }
  append(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  getBoundingClientRect() {
    return this._rect;
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  contains(node) {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parent;
    }
    return false;
  }
  closest(selector) {
    if (selector === '[data-action]') {
      let cur = this;
      while (cur) {
        if (cur.dataset && cur.dataset.action) return cur;
        cur = cur.parent;
      }
      return null;
    }
    return null;
  }
  _walk(fn) {
    for (const c of this.children) {
      fn(c);
      c._walk(fn);
    }
  }
  querySelectorAll(selector) {
    const out = [];
    this._walk((node) => {
      if (selector === '[data-action]' && node.dataset && node.dataset.action) out.push(node);
      else if (selector.startsWith('#') && node.id === selector.slice(1)) out.push(node);
      else if (selector.startsWith('.') && node.classList.contains(selector.slice(1))) out.push(node);
    });
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createMockTouchEnv() {
  const win = new MockEventTarget();
  const doc = new MockEventTarget();
  doc.hidden = false;

  const touchRoot = new MockElement({
    id: 'touch-controls',
    classes: ['active'],
    rect: { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 }
  });

  const moveZone = touchRoot.append(new MockElement({
    id: 'touch-move-zone',
    classes: ['touch-move-zone'],
    rect: { left: 0, top: 472, right: 168, bottom: 844, width: 168, height: 372 }
  }));
  moveZone.append(new MockElement({
    id: 'touch-joy-base',
    classes: ['touch-joy-base'],
    rect: { left: 20, top: 700, right: 152, bottom: 808, width: 132, height: 108 }
  })).append(new MockElement({
    id: 'touch-move-knob',
    classes: ['touch-move-knob'],
    rect: { left: 60, top: 728, right: 112, bottom: 780, width: 52, height: 52 }
  }));

  const actionRow = touchRoot.append(new MockElement({
    classes: ['touch-action-row'],
    rect: { left: 192, top: 724, right: 372, bottom: 802, width: 180, height: 78 }
  }));

  const jumpBtn = actionRow.append(new MockElement({
    id: 'btn-touch-jump',
    classes: ['t-btn', 't-jump'],
    dataset: { action: 'up' },
    rect: { left: 192, top: 724, right: 270, bottom: 802, width: 78, height: 78 }
  }));

  const actionBtn = actionRow.append(new MockElement({
    id: 'btn-touch-action',
    classes: ['t-btn', 't-action'],
    dataset: { action: 'action', spikeReady: 'false', energy: '0' },
    rect: { left: 294, top: 724, right: 372, bottom: 802, width: 78, height: 78 }
  }));
  const iconEl = actionBtn.append(new MockElement({ id: 'touch-action-icon', classes: ['t-btn-icon'] }));
  iconEl.textContent = '⚡';
  const labelEl = actionBtn.append(new MockElement({ id: 'touch-action-label', classes: ['t-btn-label'] }));
  labelEl.textContent = 'ĐÁNH';
  const fillEl = actionBtn.append(new MockElement({ id: 'touch-spike-fill', classes: ['t-spike-fill'] }));
  const countEl = actionBtn.append(new MockElement({ id: 'touch-spike-count', classes: ['t-spike-count'] }));
  countEl.textContent = '0/10';

  return { win, doc, touchRoot, moveZone, jumpBtn, actionBtn, iconEl, labelEl, fillEl, countEl };
}

function makePointerEvt(pointerId, target, clientX, clientY) {
  return { pointerId, target, clientX, clientY };
}

// 1. Simultaneous 2-pointer (NHẢY + ĐÁNH) and 3-pointer (Move + NHẢY + ĐÁNH)
runTest('1. Simultaneous 2-pointer NHẢY + ĐÁNH (both directions) & Joykey multi-touch', () => {
  const env = createMockTouchEnv();
  let fakeNow = 100;
  const input = createInputManager({ touchRoot: env.touchRoot, now: () => fakeNow, win: env.win, doc: env.doc });

  // Press NHẢY (pointer 1) + ĐÁNH (pointer 2) simultaneously
  const e1 = env.touchRoot.emit('pointerdown', makePointerEvt(1, env.jumpBtn, 231, 763));
  const e2 = env.touchRoot.emit('pointerdown', makePointerEvt(2, env.actionBtn, 333, 763));
  assert.equal(e1.preventDefaultCalled, false, 'pointerdown should not call preventDefault');
  assert.equal(e2.preventDefaultCalled, false, 'pointerdown should not call preventDefault');

  assert.equal(env.jumpBtn.classList.contains('pressed'), true);
  assert.equal(env.actionBtn.classList.contains('pressed'), true);
  assert.equal(env.jumpBtn.classList.contains('confirm-pulse'), true);
  assert.equal(env.actionBtn.classList.contains('confirm-pulse'), true);

  const res = input.readInputs('ai');
  assert.equal(res.p1.up, true, 'NHẢY must be active');
  assert.equal(res.p1.action, true, 'ĐÁNH must be active simultaneously');
  assert.equal(res.meta.jumpCount, 1);
  assert.equal(res.meta.actionCount, 1);

  env.win.emit('pointerup', makePointerEvt(1, env.jumpBtn, 231, 763));
  env.win.emit('pointerup', makePointerEvt(2, env.actionBtn, 333, 763));

  // Reverse order: hold ĐÁNH first, move Joykey, then press NHẢY
  fakeNow = 500;
  env.touchRoot.emit('pointerdown', makePointerEvt(10, env.actionBtn, 333, 763));
  env.touchRoot.emit('pointerdown', makePointerEvt(11, env.moveZone, 60, 754));
  env.touchRoot.emit('pointerdown', makePointerEvt(12, env.jumpBtn, 231, 763));

  const res3 = input.readInputs('ai');
  assert.equal(res3.p1.left, true, 'Joykey left stays active alongside buttons');
  assert.equal(res3.p1.action, true, 'Held ĐÁNH stays active when NHẢY pressed');
  assert.equal(res3.p1.up, true, 'NHẢY registers while holding ĐÁNH');
  assert.equal(res3.meta.jumpCount, 2);
  assert.equal(res3.meta.actionCount, 2);

  input.dispose();
});

// 2. NHẢY then ĐÁNH within 100 ms -> Jump-Spike combo & immediate mid-air strike
runTest('2. NHẢY then ĐÁNH 100 ms apart -> jump-spike & immediate mid-air strike (physics untouched)', () => {
  const env = createMockTouchEnv();
  let fakeNow = 0;
  const input = createInputManager({ touchRoot: env.touchRoot, now: () => fakeNow, win: env.win, doc: env.doc });

  assert.equal(DEFAULT_INPUT_BUFFER_MS, 150);

  // Tap NHẢY at t = 0ms
  env.touchRoot.emit('pointerdown', makePointerEvt(1, env.jumpBtn, 231, 763));
  let stepInput = input.readInputs('practice');
  assert.equal(stepInput.p1.up, true);
  fakeNow = 35;
  env.win.emit('pointerup', makePointerEvt(1, env.jumpBtn, 231, 763));

  // Tap ĐÁNH at t = 100ms (inside 150ms buffer)
  fakeNow = 100;
  input.setMatchContext({ onGround: false, inAir: true, spikeReady: false, energy: 0 });
  env.touchRoot.emit('pointerdown', makePointerEvt(2, env.actionBtn, 333, 763));
  stepInput = input.readInputs('practice');
  assert.equal(stepInput.p1.action, true);
  assert.equal(stepInput.meta.jumpSpike, true, 'NHẢY -> ĐÁNH in 100ms must trigger jump-spike');
  assert.equal(stepInput.meta.jumpSpikeCount, 1);
  assert.equal(stepInput.meta.airStrike, true);

  // Integration check with real MatchController + untouched physics.js
  const match = createMatchController();
  match.startMatch({ mode: 'practice' });
  fakeNow = 1000;
  input.clearAll();
  input.setMatchContext({ onGround: true, inAir: false, spikeReady: false, energy: 0 });

  env.touchRoot.emit('pointerdown', makePointerEvt(3, env.jumpBtn, 231, 763));
  for (let i = 0; i < 12; i++) {
    // ~100ms jump ascent (12 * 8.33ms)
    const p1Pos = match.state.phys.p1;
    input.setMatchContext({ onGround: p1Pos.onGround, inAir: !p1Pos.onGround, spikeReady: false, energy: 0 });
    const frame = input.readInputs('practice');
    match.step(FIXED_DT, frame.p1, frame.p2);
    fakeNow += FIXED_DT * 1000;
    if (i === 3) {
      env.win.emit('pointerup', makePointerEvt(3, env.jumpBtn, 231, 763));
    }
  }
  assert.equal(match.state.phys.p1.onGround, false, 'Player should be airborne after 100ms jump');

  // Position ball near airborne player and press ĐÁNH
  match.state.phys.ball.x = match.state.phys.p1.x + 0.7;
  match.state.phys.ball.y = match.state.phys.p1.y + 0.25;
  match.state.phys.ball.vx = 0;
  match.state.phys.ball.vy = 0;

  input.setMatchContext({ onGround: false, inAir: true, spikeReady: false, energy: 0 });
  env.touchRoot.emit('pointerdown', makePointerEvt(4, env.actionBtn, 333, 763));
  const strikeFrame = input.readInputs('practice');
  assert.equal(strikeFrame.meta.jumpSpike, true);

  const { events } = match.step(FIXED_DT, strikeFrame.p1, strikeFrame.p2);
  const hitEv = events.find((e) => e.type === 'ball_hit');
  assert.ok(hitEv, 'Air strike must hit ball immediately without waiting to land');
  assert.equal(hitEv.isStrike, true);
  assert.equal(hitEv.aerialBoost, true);

  // Verify 200ms gap does NOT register as jump-spike
  fakeNow = 2000;
  input.clearAll();
  input.setMatchContext({ onGround: true, inAir: false, spikeReady: false, energy: 0 });
  env.touchRoot.emit('pointerdown', makePointerEvt(5, env.jumpBtn, 231, 763));
  env.win.emit('pointerup', makePointerEvt(5, env.jumpBtn, 231, 763));
  fakeNow = 2200;
  env.touchRoot.emit('pointerdown', makePointerEvt(6, env.actionBtn, 333, 763));
  const lateFrame = input.readInputs('practice');
  assert.equal(lateFrame.meta.jumpSpike, false, '200ms gap (>150ms) should not be flagged jump-spike');

  input.dispose();
});

// 3. Hold ĐÁNH continuously for 1 second -> ONLY 1 command
runTest('3. Hold ĐÁNH continuously for 1 second -> only 1 strike command until release & re-press', () => {
  const env = createMockTouchEnv();
  let fakeNow = 0;
  const input = createInputManager({ touchRoot: env.touchRoot, now: () => fakeNow, win: env.win, doc: env.doc });

  env.touchRoot.emit('pointerdown', makePointerEvt(7, env.actionBtn, 333, 763));
  let triggeredTicks = 0;
  let activeTicksInsideBuffer = 0;
  let activeTicksAfterBuffer = 0;

  for (let ms = 0; ms <= 1000; ms += 10) {
    fakeNow = ms;
    env.touchRoot.emit('pointermove', makePointerEvt(7, env.actionBtn, 334, 762));
    const res = input.readInputs('practice');
    if (res.meta.actionTriggered) triggeredTicks += 1;
    if (res.p1.action) {
      if (ms <= 150) activeTicksInsideBuffer += 1;
      else activeTicksAfterBuffer += 1;
    }
  }

  assert.equal(triggeredTicks, 1, 'Continuous 1s hold must trigger exactly 1 edge');
  assert.equal(input.getCommandState().actionCount, 1, 'actionCount must stay 1 while held');
  assert.ok(activeTicksInsideBuffer > 0);
  assert.equal(activeTicksAfterBuffer, 0, 'After 150ms buffer, continuous hold must not keep firing');

  // Re-pressing without releasing must still stay blocked; only release + press fires #2
  env.touchRoot.emit('pointerdown', makePointerEvt(7, env.actionBtn, 333, 763));
  assert.equal(input.getCommandState().actionCount, 1);

  fakeNow = 1020;
  env.win.emit('pointerup', makePointerEvt(7, env.actionBtn, 333, 763));
  fakeNow = 1040;
  env.touchRoot.emit('pointerdown', makePointerEvt(8, env.actionBtn, 333, 763));
  const second = input.readInputs('practice');
  assert.equal(second.meta.actionTriggered, true);
  assert.equal(input.getCommandState().actionCount, 2);

  input.dispose();
});

// 4. ĐÁNH at 10 energy -> triggers Tuyệt chiêu (SPIKE shown on button), hidden below 10, Q/E preserved
runTest('4. Merged ĐÁNH/SPIKE button UI & 10-energy SPIKE trigger (including mid-air + Q/E)', () => {
  const env = createMockTouchEnv();
  let fakeNow = 0;
  const input = createInputManager({ touchRoot: env.touchRoot, now: () => fakeNow, win: env.win, doc: env.doc });

  // Energy 0 and 9 -> button stays ĐÁNH, NO SPIKE text
  for (const e of [0, 9]) {
    const uiRes = syncActionButtonSpikeUi(env.actionBtn, { energy: e, maxEnergy: COMBO_MAX_ENERGY });
    assert.equal(uiRes.isReady, false);
    assert.equal(env.labelEl.textContent, 'ĐÁNH');
    assert.equal(env.labelEl.textContent.includes('SPIKE'), false);
    assert.equal(env.countEl.textContent, `${e}/10`);
    assert.equal(env.actionBtn.classList.contains('spike-ready'), false);
  }

  // Tapping below 10 energy must NOT trigger combo
  input.setMatchContext({ onGround: true, inAir: false, spikeReady: false, energy: 9 });
  env.touchRoot.emit('pointerdown', makePointerEvt(20, env.actionBtn, 333, 763));
  const normalPress = input.readInputs('practice');
  assert.equal(normalPress.p1.action, true);
  assert.equal(normalPress.p1.combo, false);
  env.win.emit('pointerup', makePointerEvt(20, env.actionBtn, 333, 763));

  // Energy reaches 10 -> SPIKE appears on ĐÁNH button
  fakeNow = 300;
  const readyRes = syncActionButtonSpikeUi(env.actionBtn, { energy: 10, maxEnergy: COMBO_MAX_ENERGY });
  assert.equal(readyRes.isReady, true);
  assert.equal(env.iconEl.textContent, '🔥');
  assert.equal(env.labelEl.textContent, 'SPIKE');
  assert.equal(env.countEl.textContent, '10/10');
  assert.equal(env.fillEl.style.width, '100%');
  assert.equal(env.actionBtn.classList.contains('spike-ready'), true);

  // Mid-air tap with 10 energy -> activates Tuyệt chiêu in match controller!
  const match = createMatchController();
  match.startMatch({ mode: 'practice' });
  match.fillPracticeCombo('left');
  match.state.phys.p1.onGround = false;
  match.state.phys.p1.y = GROUND_Y + PLAYER_R + 1.0;
  match.state.phys.ball.x = match.state.phys.p1.x + 0.6;
  match.state.phys.ball.y = match.state.phys.p1.y + 0.2;

  input.setMatchContext({ onGround: false, inAir: true, spikeReady: true, energy: 10 });
  env.touchRoot.emit('pointerdown', makePointerEvt(21, env.actionBtn, 333, 763));
  const spikeFrame = input.readInputs('practice');
  assert.equal(spikeFrame.p1.combo, true, '10-energy ĐÁNH press must assert p1.combo');
  assert.equal(spikeFrame.meta.spikeActivated, true);
  assert.equal(spikeFrame.meta.airComboCount, 1);

  const { events } = match.step(FIXED_DT, spikeFrame.p1, spikeFrame.p2);
  assert.ok(events.some((e) => e.type === 'combo_activate'), 'MatchController must activate Tuyệt chiêu');
  const comboHit = events.find((e) => e.type === 'combo_hit');
  assert.ok(comboHit, 'Air Tuyệt chiêu tap near ball must execute combo_hit');
  assert.equal(comboHit.aerialBoost, true);
  assert.equal(match.state.phys.ball.isStrike, true);

  // Keyboard Q / E must remain functional regardless of touch state
  env.win.emit('pointerup', makePointerEvt(21, env.actionBtn, 333, 763));
  fakeNow = 600;
  env.win.emit('keydown', { code: 'KeyQ' });
  assert.equal(input.readInputs('practice').p1.combo, true, 'Keyboard Q must still trigger SPIKE');
  env.win.emit('keyup', { code: 'KeyQ' });
  env.win.emit('keydown', { code: 'KeyE' });
  assert.equal(input.readInputs('practice').p1.combo, true, 'Keyboard E must still trigger SPIKE');
  env.win.emit('keyup', { code: 'KeyE' });

  input.dispose();
});

// 5. 10 consecutive "NHẢY then ĐÁNH" cycles spaced 200 ms apart -> zero missed
runTest('5. 10 consecutive "NHẢY then ĐÁNH" cycles every 200 ms -> 0 missed', () => {
  const env = createMockTouchEnv();
  let fakeNow = 0;
  const input = createInputManager({ touchRoot: env.touchRoot, now: () => fakeNow, win: env.win, doc: env.doc });

  for (let i = 0; i < 10; i++) {
    const startMs = i * 200;
    fakeNow = startMs;
    input.setMatchContext({ onGround: true, inAir: false, spikeReady: false, energy: 0 });
    env.touchRoot.emit('pointerdown', makePointerEvt(100 + i * 2, env.jumpBtn, 231, 763));
    const jumpTick = input.readInputs('practice');
    assert.equal(jumpTick.meta.jumpTriggered, true, `Cycle ${i}: jump trigger missed`);
    assert.equal(jumpTick.p1.up, true, `Cycle ${i}: p1.up false`);

    fakeNow = startMs + 40;
    env.win.emit('pointerup', makePointerEvt(100 + i * 2, env.jumpBtn, 231, 763));

    fakeNow = startMs + 100;
    input.setMatchContext({ onGround: false, inAir: true, spikeReady: false, energy: 0 });
    env.touchRoot.emit('pointerdown', makePointerEvt(101 + i * 2, env.actionBtn, 333, 763));
    const actionTick = input.readInputs('practice');
    assert.equal(actionTick.meta.actionTriggered, true, `Cycle ${i}: action trigger missed`);
    assert.equal(actionTick.meta.jumpSpike, true, `Cycle ${i}: jump-spike missed`);
    assert.equal(actionTick.p1.action, true, `Cycle ${i}: p1.action false`);

    fakeNow = startMs + 140;
    env.win.emit('pointerup', makePointerEvt(101 + i * 2, env.actionBtn, 333, 763));
  }

  const stats = input.getCommandState();
  assert.equal(stats.jumpCount, 10);
  assert.equal(stats.actionCount, 10);
  assert.equal(stats.jumpSpikeCount, 10);

  input.dispose();
});

// 6. Hit area (+12px, extra on NHẢY), no iOS-breaking preventDefault, and pointercancel reset
runTest('6. Expanded hit area (+12px/+14px), no iOS preventDefault, and pointercancel recovery', () => {
  const env = createMockTouchEnv();
  let fakeNow = 0;
  const input = createInputManager({ touchRoot: env.touchRoot, now: () => fakeNow, win: env.win, doc: env.doc });

  // Verify NO touchstart/touchmove listeners on touchRoot
  const touchListeners = env.touchRoot.listenerOptions.filter(
    (entry) => entry.type === 'touchstart' || entry.type === 'touchmove'
  );
  assert.equal(touchListeners.length, 0, 'Must not attach blocking touchstart/touchmove preventDefault listeners');

  // Tap 11px outside ĐÁNH right edge (actionBtn right = 372 -> tap 383)
  const edgeAction = env.touchRoot.emit('pointerdown', makePointerEvt(50, env.touchRoot, 383, 763));
  assert.equal(edgeAction.preventDefaultCalled, false);
  assert.equal(input.getCommandState().actionCount, 1, '+12px expanded hit area for ĐÁNH must register');
  env.win.emit('pointerup', makePointerEvt(50, env.touchRoot, 383, 763));

  // Tap 13px outside NHẢY top/left (jumpBtn top = 724 -> tap 711)
  fakeNow = 300;
  const edgeJump = env.touchRoot.emit('pointerdown', makePointerEvt(51, env.touchRoot, 231, 711));
  assert.equal(edgeJump.preventDefaultCalled, false);
  assert.equal(input.getCommandState().jumpCount, 1, 'Expanded hit area for NHẢY must register');

  // Simulate incoming call / app switch firing pointercancel mid-press
  fakeNow = 320;
  env.win.emit('pointerdown', makePointerEvt(52, env.actionBtn, 333, 763));
  env.touchRoot.emit('pointerdown', makePointerEvt(52, env.actionBtn, 333, 763));
  assert.equal(env.jumpBtn.classList.contains('pressed'), true);
  assert.equal(env.actionBtn.classList.contains('pressed'), true);

  env.win.emit('pointercancel', makePointerEvt(51, env.jumpBtn, 231, 711));
  env.win.emit('pointercancel', makePointerEvt(52, env.actionBtn, 333, 763));

  const stateAfterCancel = input.getCommandState();
  assert.equal(stateAfterCancel.jumpPointersCount, 0);
  assert.equal(stateAfterCancel.actionPointersCount, 0);
  assert.equal(stateAfterCancel.jumpLatched, false);
  assert.equal(stateAfterCancel.actionLatched, false);
  assert.equal(env.jumpBtn.classList.contains('pressed'), false);
  assert.equal(env.actionBtn.classList.contains('pressed'), false);

  const afterCancelRead = input.readInputs('practice');
  assert.equal(afterCancelRead.p1.up, false);
  assert.equal(afterCancelRead.p1.action, false);

  // Subsequent normal tap recovers cleanly
  fakeNow = 500;
  env.touchRoot.emit('pointerdown', makePointerEvt(53, env.actionBtn, 333, 763));
  assert.equal(input.readInputs('practice').p1.action, true);

  input.dispose();
});

// 7. HTML & CSS structural verification (no separate SPIKE button, equal circular sizes)
runTest('7. Structural check of index.html and style.css touch buttons', () => {
  const html = fs.readFileSync(path.join(VOLLEYBALL_DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(VOLLEYBALL_DIR, 'css/style.css'), 'utf8');

  assert.equal(html.includes('btn-touch-combo'), false, 'Separate SPIKE button must be removed from HTML');
  assert.equal(html.includes('id="btn-touch-jump"'), true);
  assert.equal(html.includes('id="btn-touch-action"'), true);
  assert.equal(html.includes('id="touch-spike-meter"'), true);

  assert.equal(css.includes('--t-btn-size: 84px;'), true, 'Tablet/default size >= 84px');
  assert.equal(css.includes('--t-btn-size: 76px;'), true, 'Phone min size >= 76px');
  assert.equal(css.includes('.t-btn::before') && css.includes('inset: -12px;'), true, '+12px CSS hit area present');
  assert.equal(/\.t-combo\b/.test(css), false, 'Old .t-combo rule should be removed');
});

console.log('ALL 7 TOUCH INPUT TEST SUITES PASSED.');
