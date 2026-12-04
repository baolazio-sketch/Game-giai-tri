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

  function syncTouchVisuals() {
    if (!touchRoot) return;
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
        moveKnobEl.style.opacity = '1';
        moveKnobEl.style.left = `${activeZone.currX}px`;
        moveKnobEl.style.top = `${activeZone.currY}px`;
      } else {
        movePadEl.classList.remove('active');
        moveKnobEl.style.opacity = '0';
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
      // Also an immediate tap on the left or right half of the pad gives instant responsiveness if dragged >= 10px.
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
    const btn = e.target.closest('[data-action]');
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

  function onVisibilityChange() {
    if (document.hidden) clearAll();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearAll);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (touchRoot) {
    touchRoot.addEventListener('pointerdown', onPointerDown);
    touchRoot.addEventListener('pointermove', onPointerMove);
    touchRoot.addEventListener('pointerup', releasePointer);
    touchRoot.addEventListener('pointercancel', releasePointer);
    touchRoot.addEventListener('lostpointercapture', releasePointer);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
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
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (touchRoot) {
        touchRoot.removeEventListener('pointerdown', onPointerDown);
        touchRoot.removeEventListener('pointermove', onPointerMove);
        touchRoot.removeEventListener('pointerup', releasePointer);
        touchRoot.removeEventListener('pointercancel', releasePointer);
        touchRoot.removeEventListener('lostpointercapture', releasePointer);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', releasePointer);
        window.removeEventListener('pointercancel', releasePointer);
      }
    }
  };
}
