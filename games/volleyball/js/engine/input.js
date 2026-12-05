const GAME_KEYS = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'ShiftLeft', 'Space', 'KeyF', 'KeyZ',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter', 'Slash',
  'ShiftRight', 'Numpad0', 'Backslash'
]);

const NEUTRAL = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  action: false,
  combo: false
});

export const DEFAULT_INPUT_BUFFER_MS = 150;
const DEFAULT_BUTTON_HIT_PADDING_PX = 12;
const JUMP_BUTTON_HIT_PADDING_PX = 14;
const CONFIRM_RING_DURATION_MS = 280;

export function createInputManager({
  touchRoot = null,
  now = null,
  bufferMs = DEFAULT_INPUT_BUFFER_MS,
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null
} = {}) {
  const INPUT_BUFFER_MS = Math.max(0, Number(bufferMs) || DEFAULT_INPUT_BUFFER_MS);
  const getNow = typeof now === 'function'
    ? now
    : () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  const keysDown = new Set();

  // Independent per-control pointer tracking (multi-touch safe: NHẢY, ĐÁNH, Move never block each other)
  const jumpPointers = new Set();
  const actionPointers = new Set();
  const moveZones = new Map(); // pointerId -> { originX, baseR, maxTravel, anchoredCenter, knobX, knobY, dir, swipeUp }

  let locked = false;

  // Latch state: guarantees 1 press = 1 command (never repeats while held until released & pressed again)
  let jumpLatched = false;
  let actionLatched = false;

  // 150ms command buffers + jump-spike combo state
  let jumpPressAt = -Infinity;
  let jumpBufferUntil = -Infinity;
  let jumpArmed = false;
  let jumpPulsePending = false;
  let jumpDeliveredOnGround = false;

  let actionPressAt = -Infinity;
  let actionBufferUntil = -Infinity;
  let actionPulsePending = false;
  let actionConsumed = false;
  let actionTriggeredCombo = false;
  let comboBufferUntil = -Infinity;
  let actionWasJumpSpike = false;
  let pendingJumpSpikeEdge = false;

  let jumpCount = 0;
  let actionCount = 0;
  let jumpSpikeCount = 0;
  let comboActivationCount = 0;
  let airStrikeCount = 0;
  let airComboCount = 0;

  let matchContext = {
    onGround: true,
    inAir: false,
    spikeReady: false,
    energy: 0
  };

  const confirmTimers = new Map();

  const movePadEl = touchRoot ? touchRoot.querySelector('#touch-move-zone') : null;
  const joyBaseEl = touchRoot ? touchRoot.querySelector('#touch-joy-base') : null;
  const moveKnobEl = touchRoot ? touchRoot.querySelector('#touch-move-knob') : null;
  const jumpBtnEl = touchRoot
    ? (touchRoot.querySelector('#btn-touch-jump') || touchRoot.querySelector('[data-action="up"]'))
    : null;
  const actionBtnEl = touchRoot
    ? (touchRoot.querySelector('#btn-touch-action') || touchRoot.querySelector('[data-action="action"]'))
    : null;

  function clearConfirmTimers() {
    for (const timer of confirmTimers.values()) {
      clearTimeout(timer);
    }
    confirmTimers.clear();
    if (jumpBtnEl) jumpBtnEl.classList?.remove('confirm-pulse');
    if (actionBtnEl) actionBtnEl.classList?.remove('confirm-pulse');
  }

  function triggerConfirmRing(btn) {
    if (!btn || !btn.classList) return;
    const prev = confirmTimers.get(btn);
    if (prev) clearTimeout(prev);
    btn.classList.remove('confirm-pulse');
    if (typeof btn.offsetWidth === 'number') {
      void btn.offsetWidth;
    }
    btn.classList.add('confirm-pulse');
    const id = setTimeout(() => {
      confirmTimers.delete(btn);
      btn.classList.remove('confirm-pulse');
    }, CONFIRM_RING_DURATION_MS);
    confirmTimers.set(btn, id);
  }

  function isSpikeReady() {
    if (matchContext.spikeReady) return true;
    if (actionBtnEl && actionBtnEl.dataset && actionBtnEl.dataset.spikeReady === 'true') {
      return true;
    }
    return Boolean(actionBtnEl && actionBtnEl.classList && actionBtnEl.classList.contains('spike-ready'));
  }

  function pruneStaleButtonTouches() {
    if (!touchRoot) return;
    const touchActive = touchRoot.classList ? touchRoot.classList.contains('active') : true;
    if (!touchActive) {
      if (jumpPointers.size > 0) {
        jumpPointers.clear();
        jumpLatched = false;
      }
      if (actionPointers.size > 0) {
        actionPointers.clear();
        actionLatched = false;
      }
      return;
    }
    if (jumpBtnEl && jumpBtnEl.disabled && jumpPointers.size > 0) {
      jumpPointers.clear();
      jumpLatched = false;
    }
    if (actionBtnEl && actionBtnEl.disabled && actionPointers.size > 0) {
      actionPointers.clear();
      actionLatched = false;
    }
  }

  function syncTouchVisuals() {
    if (!touchRoot) return;
    pruneStaleButtonTouches();

    if (jumpBtnEl && jumpBtnEl.classList) {
      jumpBtnEl.classList.toggle('pressed', jumpPointers.size > 0);
    }
    if (actionBtnEl && actionBtnEl.classList) {
      actionBtnEl.classList.toggle('pressed', actionPointers.size > 0);
    }

    if (moveKnobEl && movePadEl) {
      let activeZone = null;
      for (const z of moveZones.values()) {
        activeZone = z;
        break;
      }
      if (activeZone) {
        movePadEl.classList.add('active');
        if (joyBaseEl) {
          joyBaseEl.classList.add('active');
          joyBaseEl.classList.toggle('dir-left', activeZone.dir < 0);
          joyBaseEl.classList.toggle('dir-right', activeZone.dir > 0);
        }
        moveKnobEl.style.setProperty('--jx', `${activeZone.knobX.toFixed(1)}px`);
        moveKnobEl.style.setProperty('--jy', `${activeZone.knobY.toFixed(1)}px`);
        moveKnobEl.classList.add('dragging');
      } else {
        movePadEl.classList.remove('active');
        if (joyBaseEl) {
          joyBaseEl.classList.remove('active', 'dir-left', 'dir-right');
        }
        moveKnobEl.style.setProperty('--jx', '0px');
        moveKnobEl.style.setProperty('--jy', '0px');
        moveKnobEl.classList.remove('dragging');
      }
    }
  }

  function resetCommandBuffers() {
    jumpLatched = false;
    actionLatched = false;
    jumpPressAt = -Infinity;
    jumpBufferUntil = -Infinity;
    jumpArmed = false;
    jumpPulsePending = false;
    jumpDeliveredOnGround = false;

    actionPressAt = -Infinity;
    actionBufferUntil = -Infinity;
    actionPulsePending = false;
    actionConsumed = false;
    actionTriggeredCombo = false;
    comboBufferUntil = -Infinity;
    actionWasJumpSpike = false;
    pendingJumpSpikeEdge = false;
  }

  function clearAll() {
    keysDown.clear();
    jumpPointers.clear();
    actionPointers.clear();
    moveZones.clear();
    resetCommandBuffers();
    clearConfirmTimers();
    syncTouchVisuals();
  }

  function onKeyDown(e) {
    if (GAME_KEYS.has(e.code) && !locked && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (locked) return;
    keysDown.add(e.code);
  }

  function onKeyUp(e) {
    keysDown.delete(e.code);
  }

  function clampHorizontalKnob(dx, maxTravel) {
    if (dx > maxTravel) return maxTravel;
    if (dx < -maxTravel) return -maxTravel;
    return dx;
  }

  function updateMoveZone(pointerId, clientX, clientY, isStart) {
    if (!movePadEl) return;
    const targetEl = joyBaseEl || movePadEl;
    const baseRect = typeof targetEl.getBoundingClientRect === 'function'
      ? targetEl.getBoundingClientRect()
      : { left: 0, top: 0, width: 120, height: 96 };
    const baseCx = baseRect.left + baseRect.width / 2;
    const baseCy = baseRect.top + baseRect.height / 2;
    const baseR = Math.max(44, baseRect.width / 2);
    const maxTravel = Math.round(baseR * 0.64);

    if (isStart) {
      // +20% wider touch catch radius around Joykey (2.0x baseR) to prevent missed taps
      const distToBase = Math.hypot(clientX - baseCx, clientY - baseCy);
      const anchoredCenter = Boolean(joyBaseEl && distToBase <= baseR * 2.0);
      const originX = anchoredCenter ? baseCx : clientX;
      const dx = anchoredCenter ? (clientX - originX) : 0;
      const knobX = clampHorizontalKnob(dx, maxTravel);
      const dir = anchoredCenter ? (dx < -10 ? -1 : (dx > 10 ? 1 : 0)) : 0;

      moveZones.set(pointerId, {
        originX,
        baseR,
        maxTravel,
        anchoredCenter,
        knobX,
        knobY: 0,
        dir,
        swipeUp: false
      });
    } else {
      const z = moveZones.get(pointerId);
      if (!z) return;
      const dx = clientX - z.originX;
      z.knobX = clampHorizontalKnob(dx, z.maxTravel);
      z.knobY = 0;
      z.dir = dx < -8 ? -1 : (dx > 8 ? 1 : 0);
      z.swipeUp = false;
    }
  }

  function findButtonByExpandedHitArea(clientX, clientY) {
    if (!touchRoot || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const buttons = touchRoot.querySelectorAll('[data-action]');
    let bestBtn = null;
    let bestDist = Infinity;

    buttons.forEach((btn) => {
      if (!btn || btn.disabled || typeof btn.getBoundingClientRect !== 'function') return;
      const rect = btn.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const action = btn.dataset?.action;
      const pad = action === 'up' ? JUMP_BUTTON_HIT_PADDING_PX : DEFAULT_BUTTON_HIT_PADDING_PX;
      if (
        clientX >= rect.left - pad &&
        clientX <= rect.right + pad &&
        clientY >= rect.top - pad &&
        clientY <= rect.bottom + pad
      ) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(clientX - cx, clientY - cy);
        if (dist < bestDist) {
          bestDist = dist;
          bestBtn = btn;
        }
      }
    });

    return bestBtn;
  }

  function handleJumpPress(pointerId, btn) {
    jumpPointers.add(pointerId);
    if (!jumpLatched) {
      jumpLatched = true;
      const t = getNow();
      jumpPressAt = t;
      jumpBufferUntil = t + INPUT_BUFFER_MS;
      jumpArmed = true;
      jumpPulsePending = true;
      jumpDeliveredOnGround = false;
      pendingJumpSpikeEdge = false;
      jumpCount += 1;
      triggerConfirmRing(btn || jumpBtnEl);
    }
    syncTouchVisuals();
  }

  function handleActionPress(pointerId, btn) {
    actionPointers.add(pointerId);
    if (!actionLatched) {
      actionLatched = true;
      const t = getNow();
      actionPressAt = t;
      actionBufferUntil = t + INPUT_BUFFER_MS;
      actionPulsePending = true;
      actionConsumed = false;
      actionCount += 1;

      const isJumpSpike = (t - jumpPressAt) >= 0 && (t - jumpPressAt) <= INPUT_BUFFER_MS;
      actionWasJumpSpike = isJumpSpike;
      if (isJumpSpike) {
        jumpSpikeCount += 1;
        pendingJumpSpikeEdge = true;
      }

      const isAir = Boolean(matchContext.inAir || !matchContext.onGround || isJumpSpike);
      if (isAir) {
        airStrikeCount += 1;
      }

      const spikeNow = isSpikeReady();
      actionTriggeredCombo = spikeNow;
      if (spikeNow) {
        comboBufferUntil = t + INPUT_BUFFER_MS;
        comboActivationCount += 1;
        if (isAir) {
          airComboCount += 1;
        }
      } else {
        comboBufferUntil = -Infinity;
      }

      triggerConfirmRing(btn || actionBtnEl);
    }
    syncTouchVisuals();
  }

  function onPointerDown(e) {
    if (locked) return;

    const directBtn = (e.target && typeof e.target.closest === 'function')
      ? e.target.closest('[data-action]')
      : null;
    const hitBtn = (directBtn && !directBtn.disabled)
      ? directBtn
      : findButtonByExpandedHitArea(e.clientX, e.clientY);

    if (hitBtn && !hitBtn.disabled) {
      const act = hitBtn.dataset?.action;
      if (act === 'up') {
        handleJumpPress(e.pointerId, hitBtn);
        return;
      }
      if (act === 'action') {
        handleActionPress(e.pointerId, hitBtn);
        return;
      }
    }

    if (movePadEl && (e.target === movePadEl || movePadEl.contains?.(e.target))) {
      try {
        movePadEl.setPointerCapture?.(e.pointerId);
      } catch (_) {}
      updateMoveZone(e.pointerId, e.clientX, e.clientY, true);
      syncTouchVisuals();
    }
  }

  function onPointerMove(e) {
    if (moveZones.has(e.pointerId)) {
      updateMoveZone(e.pointerId, e.clientX, e.clientY, false);
      syncTouchVisuals();
    }
    // Never steal or cancel active button pointers on pointermove (multi-touch & expanded hit tolerance)
  }

  function releasePointer(e) {
    const pid = e.pointerId;
    let changed = false;

    if (jumpPointers.delete(pid)) {
      changed = true;
      if (jumpPointers.size === 0) {
        jumpLatched = false;
      }
    }
    if (actionPointers.delete(pid)) {
      changed = true;
      if (actionPointers.size === 0) {
        actionLatched = false;
      }
    }
    if (moveZones.delete(pid)) {
      changed = true;
    }

    if (changed) syncTouchVisuals();
  }

  function onPointerCancel(e) {
    const pid = e.pointerId;
    let changed = false;

    if (jumpPointers.delete(pid)) {
      changed = true;
      if (jumpPointers.size === 0) {
        jumpLatched = false;
        jumpArmed = false;
        jumpPulsePending = false;
        jumpDeliveredOnGround = false;
        jumpBufferUntil = -Infinity;
      }
    }
    if (actionPointers.delete(pid)) {
      changed = true;
      if (actionPointers.size === 0) {
        actionLatched = false;
        actionPulsePending = false;
        actionBufferUntil = -Infinity;
        comboBufferUntil = -Infinity;
        actionConsumed = false;
        actionTriggeredCombo = false;
        actionWasJumpSpike = false;
        pendingJumpSpikeEdge = false;
      }
    }
    if (moveZones.delete(pid)) {
      changed = true;
    }

    if (changed) syncTouchVisuals();
  }

  function onTouchEndOrCancel(e) {
    if (!e.touches || e.touches.length === 0) {
      if (e.type === 'touchcancel') {
        if (jumpPointers.size > 0 || actionPointers.size > 0 || moveZones.size > 0) {
          jumpPointers.clear();
          actionPointers.clear();
          moveZones.clear();
          resetCommandBuffers();
          syncTouchVisuals();
        }
      } else if (jumpPointers.size > 0 || actionPointers.size > 0 || moveZones.size > 0) {
        jumpPointers.clear();
        actionPointers.clear();
        moveZones.clear();
        jumpLatched = false;
        actionLatched = false;
        syncTouchVisuals();
      }
    }
  }

  function onContextMenu(e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
  }

  function onVisibilityChange() {
    if (doc && doc.hidden) clearAll();
  }

  if (win) {
    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', clearAll);
    win.addEventListener('pagehide', clearAll);
    win.addEventListener('orientationchange', clearAll);
  }
  if (doc) {
    doc.addEventListener('visibilitychange', onVisibilityChange);
  }

  if (touchRoot) {
    // Do NOT attach touchstart/touchmove preventDefault listeners (prevents dropped events on iOS Safari);
    // CSS touch-action: none suppresses browser scroll/zoom natively.
    touchRoot.addEventListener('pointerdown', onPointerDown);
    touchRoot.addEventListener('pointermove', onPointerMove);
    touchRoot.addEventListener('pointerup', releasePointer);
    touchRoot.addEventListener('pointercancel', onPointerCancel);
    touchRoot.addEventListener('lostpointercapture', releasePointer);
    touchRoot.addEventListener('contextmenu', onContextMenu);
    if (win) {
      win.addEventListener('pointermove', onPointerMove);
      win.addEventListener('pointerup', releasePointer);
      win.addEventListener('pointercancel', onPointerCancel);
      win.addEventListener('touchend', onTouchEndOrCancel, { passive: true });
      win.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true });
    }
  }

  function getZoneMove() {
    let left = false;
    let right = false;
    let up = false;
    for (const z of moveZones.values()) {
      if (z.dir < 0) left = true;
      if (z.dir > 0) right = true;
      if (z.swipeUp) up = true;
    }
    return { left, right, up };
  }

  return {
    setLocked(nextLocked) {
      locked = Boolean(nextLocked);
      if (locked) clearAll();
    },
    setMatchContext(ctx = {}) {
      if (!ctx || typeof ctx !== 'object') return;
      if ('onGround' in ctx) matchContext.onGround = Boolean(ctx.onGround);
      if ('inAir' in ctx) matchContext.inAir = Boolean(ctx.inAir);
      if ('spikeReady' in ctx) matchContext.spikeReady = Boolean(ctx.spikeReady);
      if ('energy' in ctx) matchContext.energy = Number(ctx.energy) || 0;
    },
    notifyActionConsumed() {
      actionConsumed = true;
      actionBufferUntil = -Infinity;
      comboBufferUntil = -Infinity;
    },
    clearAll,
    applyTouchLayout({ handedness = 'right', scale = 1.0, opacity = 0.85 } = {}) {
      if (!touchRoot) return;
      touchRoot.classList.toggle('left-handed', handedness === 'left');
      touchRoot.style.setProperty('--touch-scale', String(scale));
      touchRoot.style.setProperty('--touch-opacity', String(opacity));
    },
    getCommandState() {
      return {
        jumpCount,
        actionCount,
        jumpSpikeCount,
        comboActivationCount,
        airStrikeCount,
        airComboCount,
        jumpPointersCount: jumpPointers.size,
        actionPointersCount: actionPointers.size,
        moveZonesCount: moveZones.size,
        jumpLatched,
        actionLatched
      };
    },
    readInputs(mode = 'practice') {
      if (locked) {
        return {
          p1: { ...NEUTRAL },
          p2: { ...NEUTRAL },
          meta: {
            jumpTriggered: false,
            actionTriggered: false,
            jumpSpike: false,
            spikeActivated: false,
            airStrike: false,
            jumpCount,
            actionCount,
            jumpSpikeCount,
            comboActivationCount,
            airStrikeCount,
            airComboCount
          }
        };
      }

      if (jumpPointers.size > 0 || actionPointers.size > 0) {
        pruneStaleButtonTouches();
      }

      const t = getNow();
      let touchUp = false;
      const jumpTriggered = jumpPulsePending;

      if (jumpPulsePending) {
        touchUp = true;
        jumpPulsePending = false;
        if (matchContext.onGround) {
          jumpDeliveredOnGround = true;
          jumpArmed = false;
        }
      } else if (jumpArmed && t <= jumpBufferUntil && matchContext.onGround && !jumpDeliveredOnGround) {
        // Delayed landing execution inside the 150ms NHẢY input buffer
        touchUp = true;
        jumpDeliveredOnGround = true;
        jumpArmed = false;
      } else if (t > jumpBufferUntil) {
        jumpArmed = false;
      }

      const actionTriggered = actionPulsePending;
      actionPulsePending = false;
      const touchAction = !actionConsumed && t <= actionBufferUntil;
      const touchCombo = actionTriggeredCombo && !actionConsumed && t <= comboBufferUntil;

      const jumpSpike = pendingJumpSpikeEdge || (touchAction && actionWasJumpSpike);
      pendingJumpSpikeEdge = false;

      const zone = getZoneMove();
      const singlePlayer = mode !== 'pvp';
      const p1 = {
        left: keysDown.has('KeyA') || (singlePlayer && keysDown.has('ArrowLeft')) || zone.left,
        right: keysDown.has('KeyD') || (singlePlayer && keysDown.has('ArrowRight')) || zone.right,
        up: keysDown.has('KeyW') || (singlePlayer && keysDown.has('ArrowUp')) || zone.up || touchUp,
        down: keysDown.has('KeyS') || (singlePlayer && keysDown.has('ArrowDown')),
        action: keysDown.has('Space') || keysDown.has('KeyF') || keysDown.has('KeyZ') || touchAction,
        combo: keysDown.has('KeyQ') || keysDown.has('KeyE') || keysDown.has('ShiftLeft') || touchCombo
      };

      const p2 = mode === 'pvp'
        ? {
            left: keysDown.has('ArrowLeft'),
            right: keysDown.has('ArrowRight'),
            up: keysDown.has('ArrowUp'),
            down: keysDown.has('ArrowDown'),
            action: keysDown.has('Enter') || keysDown.has('NumpadEnter') || keysDown.has('Slash'),
            combo: keysDown.has('ShiftRight') || keysDown.has('Numpad0') || keysDown.has('Backslash')
          }
        : { ...NEUTRAL };

      return {
        p1,
        p2,
        meta: {
          jumpTriggered,
          actionTriggered,
          jumpSpike,
          spikeActivated: actionTriggered && actionTriggeredCombo,
          airStrike: actionTriggered && Boolean(matchContext.inAir || !matchContext.onGround || actionWasJumpSpike),
          jumpCount,
          actionCount,
          jumpSpikeCount,
          comboActivationCount,
          airStrikeCount,
          airComboCount
        }
      };
    },
    dispose() {
      clearAll();
      if (win) {
        win.removeEventListener('keydown', onKeyDown);
        win.removeEventListener('keyup', onKeyUp);
        win.removeEventListener('blur', clearAll);
        win.removeEventListener('pagehide', clearAll);
        win.removeEventListener('orientationchange', clearAll);
      }
      if (doc) {
        doc.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (touchRoot) {
        touchRoot.removeEventListener('pointerdown', onPointerDown);
        touchRoot.removeEventListener('pointermove', onPointerMove);
        touchRoot.removeEventListener('pointerup', releasePointer);
        touchRoot.removeEventListener('pointercancel', onPointerCancel);
        touchRoot.removeEventListener('lostpointercapture', releasePointer);
        touchRoot.removeEventListener('contextmenu', onContextMenu);
        if (win) {
          win.removeEventListener('pointermove', onPointerMove);
          win.removeEventListener('pointerup', releasePointer);
          win.removeEventListener('pointercancel', onPointerCancel);
          win.removeEventListener('touchend', onTouchEndOrCancel);
          win.removeEventListener('touchcancel', onTouchEndOrCancel);
        }
      }
    }
  };
}
