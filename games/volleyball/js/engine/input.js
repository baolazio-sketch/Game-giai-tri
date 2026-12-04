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
        moveKnobEl.style.display = 'block';
        moveKnobEl.style.visibility = 'visible';
        moveKnobEl.style.opacity = '1';
        moveKnobEl.style.left = `${activeZone.currX}px`;
        moveKnobEl.style.top = `${activeZone.currY}px`;
      } else {
        movePadEl.classList.remove('active');
        moveKnobEl.style.opacity = '0';
        moveKnobEl.style.visibility = 'hidden';
        moveKnobEl.style.display = 'none';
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

  function updateMoveZone(pointerId, clientX, clientY, isStart) {
    if (!movePadEl) return;
    const rect = movePadEl.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    if (isStart) {
      // Touch anywhere in left half:
      // Dragging left/right relative to touch start moves left/right.
      moveZones.set(pointerId, {
        startX: localX,
        startY: localY,
        currX: localX,
        currY: localY,
        dir: 0,
        swipeUp: false
      });
    } else {
      const z = moveZones.get(pointerId);
      if (!z) return;
      z.currX = localX;
      z.currY = localY;
      const dx = localX - z.startX;
      const dy = localY - z.startY;
      z.dir = dx < -12 ? -1 : (dx > 12 ? 1 : 0);
      z.swipeUp = dy < -44;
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
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', releasePointer);
        window.removeEventListener('pointercancel', releasePointer);
        window.removeEventListener('touchend', onTouchEndOrCancel);
        window.removeEventListener('touchcancel', onTouchEndOrCancel);
      }
    }
  };
}
