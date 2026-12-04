import {
  BALL_MAX_SPEED,
  COMBO_MAX_ENERGY,
  COMBO_CHARGE_WINDOW,
  COMBO_MIN_TOUCH_GAP,
  GROUND_Y,
  PLAYER_R
} from '../config.js';

export function applyComboShot(player, ball, comboDef) {
  const courtDir = -player.side; // +1 for left player aiming right, -1 for right player aiming left
  const inAir = player.y > GROUND_Y + PLAYER_R + 0.42;
  const archetype = comboDef.archetype;

  if (archetype === 'power_drive') {
    ball.vx = courtDir * Math.min(18.6, 14.5 * comboDef.speedMul);
    ball.vy = inAir ? -1.4 : 8.4;
  } else if (archetype === 'meteor_drop') {
    ball.vx = courtDir * (10.5 * comboDef.speedMul);
    ball.vy = comboDef.arcBias;
  } else if (archetype === 'wave_curve') {
    ball.vx = courtDir * (12.2 * comboDef.speedMul);
    ball.vy = comboDef.arcBias;
  } else if (archetype === 'high_feint') {
    ball.vx = courtDir * (8.4 * comboDef.speedMul);
    ball.vy = comboDef.arcBias;
  } else {
    // 'quick_cut'
    ball.vx = courtDir * (14.4 * comboDef.speedMul);
    ball.vy = inAir ? 1.8 : 7.8;
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    const scale = BALL_MAX_SPEED / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }

  ball.isStrike = true;
  ball.vrot = -ball.vx * 2.1;
  ball.comboFx = {
    archetype,
    colorPrimary: comboDef.colorPrimary,
    colorSecondary: comboDef.colorSecondary,
    curveAmp: comboDef.curveAmp || 0,
    extraGrav: comboDef.extraGrav || 0,
    age: 0,
    ownerSide: (player.id === 'right' || player.id === 'right2') ? 'right' : 'left',
    ownerPlayerId: player.id
  };
}

export function createComboManager() {
  const energy = { left: 0, left2: 0, right: 0, right2: 0 };
  const chargedTimer = { left: 0, left2: 0, right: 0, right2: 0 };
  const lastTouchTime = { left: -99, left2: -99, right: -99, right2: -99 };

  return {
    energy,
    chargedTimer,
    reset() {
      for (const k of ['left', 'left2', 'right', 'right2']) {
        energy[k] = 0;
        chargedTimer[k] = 0;
        lastTouchTime[k] = -99;
      }
    },
    canActivate(side) {
      return energy[side] >= COMBO_MAX_ENERGY && chargedTimer[side] <= 0;
    },
    isCharged(side) {
      return chargedTimer[side] > 0;
    },
    recordValidTouch(side, matchTime) {
      if (matchTime - lastTouchTime[side] < COMBO_MIN_TOUCH_GAP) {
        return { energy: energy[side], added: false, justUnlocked: false };
      }
      lastTouchTime[side] = matchTime;
      if (energy[side] >= COMBO_MAX_ENERGY) {
        return { energy: energy[side], added: false, justUnlocked: false };
      }
      energy[side] = Math.min(COMBO_MAX_ENERGY, energy[side] + 1);
      return {
        energy: energy[side],
        added: true,
        justUnlocked: energy[side] === COMBO_MAX_ENERGY
      };
    },
    tryActivate(side) {
      if (!this.canActivate(side)) return false;
      energy[side] = 0;
      chargedTimer[side] = COMBO_CHARGE_WINDOW;
      return true;
    },
    consumeChargeIfReady(side) {
      if (chargedTimer[side] > 0) {
        chargedTimer[side] = 0;
        return true;
      }
      return false;
    },
    fillEnergyForPractice(side = 'left') {
      energy[side] = COMBO_MAX_ENERGY;
    },
    step(dt) {
      for (const k of ['left', 'left2', 'right', 'right2']) {
        if (chargedTimer[k] > 0) chargedTimer[k] = Math.max(0, chargedTimer[k] - dt);
      }
    }
  };
}
