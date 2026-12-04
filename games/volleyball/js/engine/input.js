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

export function createInputManager({ touchRoot } = {}) {
  const keysDown = new Set();
  const activeTouches = new Map(); // pointerId -> actionKey (for buttons)
  const moveZones = new Map(); // pointerId -> { startX, startY, dir: -1|0|1, swipeUp: boolean }
  let locked = false;

  const movePadEl = touchRoot ? touchRoot.querySelector('#touch-move-zone') : null;
  const joyBaseEl = touchRoot ? touchRoot.querySelector('#touch-joy-base') : null;
  const moveKnobEl = touchRoot ? touchRoot.querySelector('#touch-move-knob') : null;

  function pruneStaleButtonTouches() {
    if (!touchRoot) return;
    const touchActive = touchRoot.classList.contains('active');
    for (const [pointerId, action] of activeTouches.entries()) {
      if (!touchActive) {
        activeTouches.delete(pointerId);
        continue;
      }
      const btn = touchRoot.querySelector(`[data-action="${action}"]`);
      if (!btn || btn.disabled || btn.classList.contains('locked')) {
        activeTouches.delete(pointerId);
      }
    }
  }

  function syncTouchVisuals() {
    if (!touchRoot) return;
    pruneStaleButtonTouches();
    const pressedKeys = new Set(activeTouches.values());
    touchRoot.querySelectorAll('[data-action]').forEach((btn) => {
      btn.classList.toggle('pressed', pressedKeys.has(btn.dataset.action));
    });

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

  function clearAll() {
    keysDown.clear();
    activeTouches.clear();
    moveZones.clear();
    syncTouchVisuals();
  }

  function onKeyDown(e) {
    if (GAME_KEYS.has(e.code) && !locked) {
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
    const baseRect = (joyBaseEl || movePadEl).getBoundingClientRect();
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

  function onPointerDown(e) {
    const btn = (e.target && typeof e.target.closest === 'function')
      ? e.target.closest('[data-action]')
      : null;
    if (btn && !btn.disabled) {
      e.preventDefault();
      if (locked) return;
      activeTouches.set(e.pointerId, btn.dataset.action);
      syncTouchVisuals();
      return;
    }
    if (movePadEl && (e.target === movePadEl || movePadEl.contains(e.target))) {
      e.preventDefault();
      if (locked) return;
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
      return;
    }
    if (!activeTouches.has(e.pointerId)) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const btn = hit ? hit.closest('[data-action]') : null;
    if (!btn || btn.disabled) {
      activeTouches.delete(e.pointerId);
      syncTouchVisuals();
    } else {
      const nextAct = btn.dataset.action;
      if (activeTouches.get(e.pointerId) !== nextAct) {
        activeTouches.set(e.pointerId, nextAct);
        syncTouchVisuals();
      }
    }
  }

  function releasePointer(e) {
    let changed = false;
    if (activeTouches.delete(e.pointerId)) changed = true;
    if (moveZones.delete(e.pointerId)) changed = true;
    if (changed) syncTouchVisuals();
  }

  function onTouchEndOrCancel(e) {
    if (!e.touches || e.touches.length === 0) {
      if (activeTouches.size > 0 || moveZones.size > 0) {
        activeTouches.clear();
        moveZones.clear();
        syncTouchVisuals();
      }
    }
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function onTouchPreventGesture(e) {
    if (e.cancelable) e.preventDefault();
  }

  function onVisibilityChange() {
    if (document.hidden) clearAll();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearAll);
  window.addEventListener('pagehide', clearAll);
  window.addEventListener('orientationchange', clearAll);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (touchRoot) {
    touchRoot.addEventListener('pointerdown', onPointerDown);
    touchRoot.addEventListener('pointermove', onPointerMove);
    touchRoot.addEventListener('pointerup', releasePointer);
    touchRoot.addEventListener('pointercancel', releasePointer);
    touchRoot.addEventListener('lostpointercapture', releasePointer);
    touchRoot.addEventListener('contextmenu', onContextMenu);
    touchRoot.addEventListener('touchstart', onTouchPreventGesture, { passive: false });
    touchRoot.addEventListener('touchmove', onTouchPreventGesture, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('touchend', onTouchEndOrCancel, { passive: true });
    window.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true });
  }

  function hasTouch(action) {
    for (const v of activeTouches.values()) {
      if (v === action) return true;
    }
    return false;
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
    clearAll,
    applyTouchLayout({ handedness = 'right', scale = 1.0, opacity = 0.85 } = {}) {
      if (!touchRoot) return;
      touchRoot.classList.toggle('left-handed', handedness === 'left');
      touchRoot.style.setProperty('--touch-scale', String(scale));
      touchRoot.style.setProperty('--touch-opacity', String(opacity));
    },
    readInputs(mode = 'practice') {
      if (locked) {
        return { p1: { ...NEUTRAL }, p2: { ...NEUTRAL } };
      }

      if (activeTouches.size > 0) {
        pruneStaleButtonTouches();
      }
      const zone = getZoneMove();
      const singlePlayer = mode !== 'pvp';
      const p1 = {
        left: keysDown.has('KeyA') || (singlePlayer && keysDown.has('ArrowLeft')) || zone.left || hasTouch('left'),
        right: keysDown.has('KeyD') || (singlePlayer && keysDown.has('ArrowRight')) || zone.right || hasTouch('right'),
        up: keysDown.has('KeyW') || (singlePlayer && keysDown.has('ArrowUp')) || zone.up || hasTouch('up'),
        down: keysDown.has('KeyS') || (singlePlayer && keysDown.has('ArrowDown')) || hasTouch('down'),
        action: keysDown.has('Space') || keysDown.has('KeyF') || keysDown.has('KeyZ') || hasTouch('action'),
        combo: keysDown.has('KeyQ') || keysDown.has('KeyE') || keysDown.has('ShiftLeft') || hasTouch('combo')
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

      return { p1, p2 };
    },
    dispose() {
      clearAll();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAll);
      window.removeEventListener('pagehide', clearAll);
      window.removeEventListener('orientationchange', clearAll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (touchRoot) {
        touchRoot.removeEventListener('pointerdown', onPointerDown);
        touchRoot.removeEventListener('pointermove', onPointerMove);
        touchRoot.removeEventListener('pointerup', releasePointer);
        touchRoot.removeEventListener('pointercancel', releasePointer);
        touchRoot.removeEventListener('lostpointercapture', releasePointer);
        touchRoot.removeEventListener('contextmenu', onContextMenu);
        touchRoot.removeEventListener('touchstart', onTouchPreventGesture);
        touchRoot.removeEventListener('touchmove', onTouchPreventGesture);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', releasePointer);
        window.removeEventListener('pointercancel', releasePointer);
        window.removeEventListener('touchend', onTouchEndOrCancel);
        window.removeEventListener('touchcancel', onTouchEndOrCancel);
      }
    }
  };
}
