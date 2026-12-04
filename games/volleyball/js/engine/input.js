const GAME_KEYS = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyF', 'KeyZ',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter', 'Slash'
]);

const NEUTRAL = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  action: false
});

export function createInputManager({ touchRoot } = {}) {
  const keysDown = new Set();
  const activeTouches = new Map(); // pointerId -> actionKey
  let locked = false;

  function syncTouchVisuals() {
    if (!touchRoot) return;
    const pressedKeys = new Set(activeTouches.values());
    touchRoot.querySelectorAll('[data-action]').forEach((btn) => {
      btn.classList.toggle('pressed', pressedKeys.has(btn.dataset.action));
    });
  }

  function clearAll() {
    keysDown.clear();
    activeTouches.clear();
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

  function onPointerDown(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    e.preventDefault();
    if (locked) return;
    if (btn.setPointerCapture) {
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    }
    activeTouches.set(e.pointerId, btn.dataset.action);
    syncTouchVisuals();
  }

  function releasePointer(e) {
    if (activeTouches.delete(e.pointerId)) {
      syncTouchVisuals();
    }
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
    touchRoot.addEventListener('pointerup', releasePointer);
    touchRoot.addEventListener('pointercancel', releasePointer);
    touchRoot.addEventListener('lostpointercapture', releasePointer);
  }

  function hasTouch(action) {
    for (const v of activeTouches.values()) {
      if (v === action) return true;
    }
    return false;
  }

  return {
    setLocked(nextLocked) {
      locked = Boolean(nextLocked);
      if (locked) clearAll();
    },
    clearAll,
    readInputs(mode = 'practice') {
      if (locked) {
        return { p1: { ...NEUTRAL }, p2: { ...NEUTRAL } };
      }

      const singlePlayer = mode !== 'pvp';
      const p1 = {
        left: keysDown.has('KeyA') || (singlePlayer && keysDown.has('ArrowLeft')) || hasTouch('left'),
        right: keysDown.has('KeyD') || (singlePlayer && keysDown.has('ArrowRight')) || hasTouch('right'),
        up: keysDown.has('KeyW') || (singlePlayer && keysDown.has('ArrowUp')) || hasTouch('up'),
        down: keysDown.has('KeyS') || (singlePlayer && keysDown.has('ArrowDown')) || hasTouch('down'),
        action: keysDown.has('Space') || keysDown.has('KeyF') || keysDown.has('KeyZ') || hasTouch('action')
      };

      const p2 = mode === 'pvp'
        ? {
            left: keysDown.has('ArrowLeft'),
            right: keysDown.has('ArrowRight'),
            up: keysDown.has('ArrowUp'),
            down: keysDown.has('ArrowDown'),
            action: keysDown.has('Enter') || keysDown.has('NumpadEnter') || keysDown.has('Slash')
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
        touchRoot.removeEventListener('pointerup', releasePointer);
        touchRoot.removeEventListener('pointercancel', releasePointer);
        touchRoot.removeEventListener('lostpointercapture', releasePointer);
      }
    }
  };
}
