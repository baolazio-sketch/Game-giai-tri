import {
  COURT_HALF_W,
  GROUND_Y,
  CEILING_Y,
  NET_HEIGHT,
  NET_HALF_W,
  NET_TOP_R,
  PLAYER_R,
  BALL_R,
  PLAYER_MAX_SPEED,
  PLAYER_ACCEL,
  PLAYER_DECEL,
  PLAYER_AIR_ACCEL,
  PLAYER_GRAVITY,
  PLAYER_FAST_FALL_MUL,
  JUMP_VELOCITY,
  JUMP_BUFFER,
  COYOTE_TIME,
  DIVE_SPEED,
  DIVE_JUMP_VY,
  DIVE_DURATION,
  DIVE_RECOVERY,
  DIVE_COOLDOWN,
  BALL_GRAVITY,
  BALL_AIR_DRAG,
  BALL_MAX_SPEED,
  BALL_MIN_HIT_SPEED,
  WALL_RESTITUTION,
  CEILING_RESTITUTION,
  NET_RESTITUTION,
  PRACTICE_GROUND_RESTITUTION,
  HIT_COOLDOWN,
  SUBSTEP_MAX_DIST,
  MAX_SUBSTEPS,
  STUCK_SPEED_EPS,
  STUCK_TIME_LIMIT,
  PLAYER_SPAWN_X,
  SERVE_X,
  SERVE_Y,
  SHOT_PRESETS,
  AIR_STRIKE_POWER_MUL,
  AIR_COMBO_POWER_MUL
} from '../config.js';
import { applyComboShot } from './combo.js';

function createPlayerState(id, side, spawnX = side * PLAYER_SPAWN_X) {
  return {
    id,
    side, // -1 left, +1 right
    x: spawnX,
    y: GROUND_Y + PLAYER_R,
    vx: 0,
    vy: 0,
    onGround: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    prevUp: false,
    diveTimer: 0,
    diveRecoveryTimer: 0,
    diveCooldown: 0,
    diveDir: -side,
    hitCooldown: 0,
    facing: -side
  };
}

export function createPhysicsState() {
  return {
    p1: createPlayerState('left', -1),
    p1b: createPlayerState('left2', -1, -2.5),
    p2: createPlayerState('right', 1),
    p2b: createPlayerState('right2', 1, 2.5),
    ball: {
      x: -SERVE_X,
      y: SERVE_Y,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      isStrike: false,
      comboFx: null,
      lastHitBy: null
    },
    ballGroundedThisRally: false,
    groundScoreCooldown: 0,
    deadBallTimer: 0,
    netEventCooldown: 0,
    wallEventCooldown: 0,
    stuckTimer: 0
  };
}

export function resetEntitiesForServe(phys, serveSide = 'left', { is2v2 = false } = {}) {
  const dir = serveSide === 'right' ? 1 : -1;
  phys.p1 = createPlayerState('left', -1, is2v2 ? -6.0 : -PLAYER_SPAWN_X);
  phys.p1b = createPlayerState('left2', -1, -2.5);
  phys.p2 = createPlayerState('right', 1, is2v2 ? 6.0 : PLAYER_SPAWN_X);
  phys.p2b = createPlayerState('right2', 1, 2.5);
  phys.ball.x = dir * SERVE_X;
  phys.ball.y = SERVE_Y;
  phys.ball.vx = 0;
  phys.ball.vy = 0;
  phys.ball.rot = 0;
  phys.ball.vrot = 0;
  phys.ball.isStrike = false;
  phys.ball.comboFx = null;
  phys.ball.lastHitBy = null;
  phys.ballGroundedThisRally = false;
  phys.groundScoreCooldown = 0;
  phys.deadBallTimer = 0;
  phys.netEventCooldown = 0;
  phys.wallEventCooldown = 0;
  phys.stuckTimer = 0;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function approach(current, target, maxDelta) {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

function normalizeInput(raw) {
  if (!raw) {
    return { left: false, right: false, up: false, down: false, action: false, combo: false };
  }
  return {
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    up: Boolean(raw.up),
    down: Boolean(raw.down),
    action: Boolean(raw.action),
    combo: Boolean(raw.combo)
  };
}

function updatePlayer(p, input, dt, events) {
  const minX = p.side === -1 ? -COURT_HALF_W + PLAYER_R : NET_HALF_W + PLAYER_R + 0.04;
  const maxX = p.side === -1 ? -NET_HALF_W - PLAYER_R - 0.04 : COURT_HALF_W - PLAYER_R;

  if (p.hitCooldown > 0) p.hitCooldown = Math.max(0, p.hitCooldown - dt);
  if (p.diveCooldown > 0) p.diveCooldown = Math.max(0, p.diveCooldown - dt);

  const upJustPressed = input.up && !p.prevUp;
  p.prevUp = input.up;

  if (upJustPressed) {
    p.jumpBufferTimer = JUMP_BUFFER;
  } else if (p.jumpBufferTimer > 0) {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  }

  if (p.onGround) {
    p.coyoteTimer = COYOTE_TIME;
  } else if (p.coyoteTimer > 0) {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveDir !== 0) {
    p.facing = moveDir;
  }

  if (p.diveTimer > 0) {
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.vx = approach(p.vx, p.diveDir * DIVE_SPEED * 0.85, 18 * dt);
    if (p.diveTimer === 0) {
      p.diveRecoveryTimer = DIVE_RECOVERY;
    }
  } else if (p.diveRecoveryTimer > 0) {
    p.diveRecoveryTimer = Math.max(0, p.diveRecoveryTimer - dt);
    p.vx = approach(p.vx, 0, PLAYER_DECEL * 1.4 * dt);
  } else {
    const targetVx = moveDir * PLAYER_MAX_SPEED;
    const accel = p.onGround
      ? (moveDir !== 0 ? PLAYER_ACCEL : PLAYER_DECEL)
      : PLAYER_AIR_ACCEL;
    p.vx = approach(p.vx, targetVx, accel * dt);

    // Jump (with jump buffer + coyote time)
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      events.push({ type: 'jump', playerId: p.id, x: p.x, y: p.y - PLAYER_R });
    } else if (
      p.onGround &&
      input.action &&
      moveDir !== 0 &&
      !input.down &&
      !input.up &&
      p.diveCooldown <= 0
    ) {
      // Dive save move on ground
      p.diveDir = moveDir;
      p.vx = moveDir * DIVE_SPEED;
      p.vy = DIVE_JUMP_VY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.diveTimer = DIVE_DURATION;
      p.diveCooldown = DIVE_COOLDOWN;
      events.push({ type: 'dive', playerId: p.id, x: p.x, y: p.y - PLAYER_R, dir: moveDir });
    }
  }

  const gravScale = (!p.onGround && input.down && p.vy < 2.0) ? PLAYER_FAST_FALL_MUL : 1.0;
  p.vy -= PLAYER_GRAVITY * gravScale * dt;

  const wasOnGround = p.onGround;
  const preLandVy = p.vy;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (p.x < minX) {
    p.x = minX;
    if (p.vx < 0) p.vx = 0;
  } else if (p.x > maxX) {
    p.x = maxX;
    if (p.vx > 0) p.vx = 0;
  }

  if (p.y <= GROUND_Y + PLAYER_R) {
    p.y = GROUND_Y + PLAYER_R;
    p.vy = 0;
    p.onGround = true;
    if (!wasOnGround) {
      events.push({
        type: 'land',
        playerId: p.id,
        x: p.x,
        y: GROUND_Y,
        impactVy: Math.abs(preLandVy)
      });
    }
  } else {
    p.onGround = false;
  }
}

// 2vs2: hai đồng đội không được đè lên nhau, chạm vào thì nảy ra
function clampPlayerToCourt(p) {
  const minX = p.side === -1 ? -COURT_HALF_W + PLAYER_R : NET_HALF_W + PLAYER_R + 0.04;
  const maxX = p.side === -1 ? -NET_HALF_W - PLAYER_R - 0.04 : COURT_HALF_W - PLAYER_R;
  p.x = clamp(p.x, minX, maxX);
  p.y = Math.max(p.y, GROUND_Y + PLAYER_R);
}

function resolveTeammateCollision(a, c) {
  const minDist = PLAYER_R * 2;
  const dist = Math.hypot(c.x - a.x, c.y - a.y);
  if (dist >= minDist) return;
  const nx = dist > 1e-5 ? (c.x - a.x) / dist : 1;
  const ny = dist > 1e-5 ? (c.y - a.y) / dist : 0;

  const push = (p, dir, amount) => {
    p.x += nx * dir * amount;
    p.y += ny * dir * amount;
    clampPlayerToCourt(p);
  };
  const overlap = () => minDist - Math.hypot(c.x - a.x, c.y - a.y);
  push(a, -1, (minDist - dist) / 2);
  push(c, 1, (minDist - dist) / 2);
  // Một người bị chặn bởi tường/sàn/lưới thì đẩy người còn lại
  if (overlap() > 1e-4) push(c, 1, overlap());
  if (overlap() > 1e-4) push(a, -1, overlap());

  const closing = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
  if (closing < 0) {
    const impulse = -closing * 0.8;
    a.vx -= impulse * nx;
    a.vy -= impulse * ny;
    c.vx += impulse * nx;
    c.vy += impulse * ny;
  }
  // Rơi trúng đầu đồng đội thì nảy lên
  if (Math.abs(ny) > 0.6) {
    const top = ny > 0 ? c : a;
    const bottom = ny > 0 ? a : c;
    top.vy = Math.max(top.vy, 4.5);
    top.onGround = false;
    if (bottom.onGround) bottom.vy = 0;
  }
}

function clampBallSpeed(b) {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > BALL_MAX_SPEED) {
    const scale = BALL_MAX_SPEED / speed;
    b.vx *= scale;
    b.vy *= scale;
  }
}

function resolveCourtAndNetCollisions(phys, prevX, prevY, options, events) {
  const b = phys.ball;
  const isPractice = options.mode === 'practice';

  // Ceiling
  if (b.y + BALL_R > CEILING_Y) {
    b.y = CEILING_Y - BALL_R;
    if (b.vy > 0) {
      const spd = b.vy;
      b.vy = -spd * CEILING_RESTITUTION;
      if (spd > 1.5 && phys.wallEventCooldown <= 0) {
        phys.wallEventCooldown = 0.06;
        events.push({ type: 'wall_hit', x: b.x, y: CEILING_Y, speed: spd });
      }
    }
  }

  // Side walls
  if (b.x - BALL_R < -COURT_HALF_W) {
    b.x = -COURT_HALF_W + BALL_R;
    if (b.vx < 0) {
      const spd = -b.vx;
      b.vx = spd * WALL_RESTITUTION;
      b.vrot = -b.vx * 1.4;
      if (spd > 1.2 && phys.wallEventCooldown <= 0) {
        phys.wallEventCooldown = 0.06;
        events.push({ type: 'wall_hit', x: -COURT_HALF_W, y: b.y, speed: spd });
      }
    }
  } else if (b.x + BALL_R > COURT_HALF_W) {
    b.x = COURT_HALF_W - BALL_R;
    if (b.vx > 0) {
      const spd = b.vx;
      b.vx = -spd * WALL_RESTITUTION;
      b.vrot = -b.vx * 1.4;
      if (spd > 1.2 && phys.wallEventCooldown <= 0) {
        phys.wallEventCooldown = 0.06;
        events.push({ type: 'wall_hit', x: COURT_HALF_W, y: b.y, speed: spd });
      }
    }
  }

  // Rounded Net Collision (vertical stem + semicircular top cap)
  const capY = NET_HEIGHT - NET_TOP_R;
  const netSideLimit = NET_HALF_W + BALL_R;

  if (b.y <= capY) {
    // Swept crossing check so high-speed shots cannot pass x=0 below net top
    const prevSide = prevX < 0 ? -1 : (prevX > 0 ? 1 : (b.x < 0 ? -1 : 1));
    const crossedNet = (prevX <= 0 && b.x >= 0) || (prevX >= 0 && b.x <= 0);
    if (crossedNet || Math.abs(b.x) < netSideLimit) {
      b.x = prevSide * (netSideLimit + 0.002);
      const speed = Math.abs(b.vx);
      b.vx = prevSide * Math.max(1.2, speed * NET_RESTITUTION);
      b.vrot = -b.vx * 1.5;
      b.isStrike = false;
      b.comboFx = null;
      if (phys.netEventCooldown <= 0) {
        phys.netEventCooldown = 0.07;
        events.push({ type: 'net_hit', x: prevSide * NET_HALF_W, y: b.y, speed });
      }
    }
  } else {
    const dx = b.x;
    const dy = b.y - capY;
    const dist = Math.hypot(dx, dy);
    const minD = NET_TOP_R + BALL_R;
    if (dist < minD) {
      let nx;
      let ny;
      let nudgeDir = 0;
      if (Math.abs(dx) < 0.08) {
        nudgeDir = Math.abs(b.vx) > 0.05 ? Math.sign(b.vx) : (prevX < 0 ? -1 : 1);
        nx = nudgeDir * 0.28;
        ny = Math.sqrt(1 - nx * nx);
      } else {
        nx = dx / dist;
        ny = dy / dist;
      }
      b.x = nx * (minD + 0.002);
      b.y = capY + ny * (minD + 0.002);

      const vn = b.vx * nx + b.vy * ny;
      const speed = Math.abs(vn);
      if (vn < 0) {
        b.vx -= (1 + NET_RESTITUTION) * vn * nx;
        b.vy -= (1 + NET_RESTITUTION) * vn * ny;
      }
      if (nudgeDir !== 0 && Math.abs(b.vx) < 1.35) {
        b.vx = nudgeDir * 1.35;
      }
      b.vrot = -b.vx * 1.4;
      b.isStrike = false;
      b.comboFx = null;
      if (phys.netEventCooldown <= 0 && speed > 0.4) {
        phys.netEventCooldown = 0.07;
        events.push({ type: 'net_hit', x: b.x, y: NET_HEIGHT, speed });
      }
    }
  }

  // Ground collision
  if (b.y - BALL_R <= GROUND_Y) {
    b.y = GROUND_Y + BALL_R;
    b.comboFx = null;
    if (options.mode === 'match' && options.allowScoring && options.continuous) {
      if (phys.groundScoreCooldown <= 0) {
        phys.groundScoreCooldown = 0.42;
        const loserSide = b.x < 0 ? 'left' : 'right';
        events.push({ type: 'ground_score', loserSide, x: b.x, continuous: true });
      }
      if (b.vy < 0) {
        const impactSpeed = -b.vy;
        b.vy = Math.max(5.8, Math.min(11.5, impactSpeed * 0.78));
        b.vx *= 0.85;
        b.vrot = -b.vx * 1.4;
        b.isStrike = false;
        if (impactSpeed > 1.0) {
          events.push({ type: 'ground_bounce', x: b.x, y: GROUND_Y, speed: impactSpeed });
        }
      } else if (b.vy < 5.2) {
        b.vy = 5.8;
      }
    } else if (options.mode === 'match' && options.allowScoring && !phys.ballGroundedThisRally) {
      phys.ballGroundedThisRally = true;
      const loserSide = b.x < 0 ? 'left' : 'right';
      b.vy = Math.abs(b.vy) * 0.45;
      b.vx *= 0.72;
      b.isStrike = false;
      events.push({ type: 'ground_score', loserSide, x: b.x });
    } else if (b.vy < 0) {
      const impactSpeed = -b.vy;
      const rest = isPractice ? PRACTICE_GROUND_RESTITUTION : 0.48;
      b.vy = impactSpeed * rest;
      if (isPractice && b.vy < 4.6) {
        b.vy = 4.6;
      }
      b.vx *= isPractice ? 0.92 : 0.75;
      b.vrot = -b.vx * 1.4;
      b.isStrike = false;
      if (impactSpeed > 1.0) {
        events.push({ type: 'ground_bounce', x: b.x, y: GROUND_Y, speed: impactSpeed });
      }
    }
  }
}

function classifyStrikeDir(p, input) {
  const forwardPressed = p.side === -1 ? input.right : input.left;
  if (input.down) return 'down';
  if (input.up) return 'up';
  if (forwardPressed) return 'forward';
  return 'neutral';
}

function applyPlayerBallHit(p, b, input, nx, ny, options, events) {
  const courtDir = -p.side;
  const inAir = p.y > GROUND_Y + PLAYER_R + SHOT_PRESETS.strikeDown.airThreshold;
  const comboDef = typeof options.consumeCombo === 'function' ? options.consumeCombo(p.id) : null;

  if (comboDef) {
    applyComboShot(p, b, comboDef);
    if (inAir) {
      b.vx *= AIR_COMBO_POWER_MUL;
      b.vy *= AIR_COMBO_POWER_MUL;
      clampBallSpeed(b);
    }
    p.hitCooldown = HIT_COOLDOWN;
    b.lastHitBy = p.id;
    events.push({
      type: 'combo_hit',
      playerId: p.id,
      comboName: comboDef.name,
      archetype: comboDef.archetype,
      colorPrimary: comboDef.colorPrimary,
      colorSecondary: comboDef.colorSecondary,
      sfxPitch: comboDef.sfxPitch,
      aerialBoost: inAir,
      x: b.x,
      y: b.y
    });
    events.push({
      type: 'ball_hit',
      playerId: p.id,
      x: b.x,
      y: b.y,
      isStrike: true,
      strikeDir: 'combo',
      validTouch: false,
      speed: Math.hypot(b.vx, b.vy)
    });
    return;
  }

  b.comboFx = null;
  const isStrike = Boolean(input.action);

  if (isStrike) {
    const strikeDir = classifyStrikeDir(p, input);
    if (strikeDir === 'down') {
      const preset = SHOT_PRESETS.strikeDown;
      b.vx = courtDir * preset.vx;
      b.vy = inAir ? preset.airVy : preset.groundVy;
    } else if (strikeDir === 'forward') {
      const preset = SHOT_PRESETS.strikeForward;
      b.vx = courtDir * preset.vx;
      b.vy = inAir ? preset.airVy : preset.groundVy;
    } else if (strikeDir === 'up') {
      const preset = SHOT_PRESETS.strikeUp;
      b.vx = courtDir * preset.vx;
      b.vy = preset.vy;
    } else {
      const preset = SHOT_PRESETS.strikeNeutral;
      b.vx = courtDir * preset.vx;
      b.vy = inAir ? preset.airVy : preset.groundVy;
    }

    if (inAir) {
      b.vx *= AIR_STRIKE_POWER_MUL;
      if (b.vy < 0) b.vy *= 1.1;
    }

    b.isStrike = true;
    b.vrot = -b.vx * 1.8;
    clampBallSpeed(b);
    p.hitCooldown = HIT_COOLDOWN;
    b.lastHitBy = p.id;
    events.push({
      type: 'ball_hit',
      playerId: p.id,
      x: b.x,
      y: b.y,
      isStrike: true,
      strikeDir,
      aerialBoost: inAir,
      validTouch: true,
      speed: Math.hypot(b.vx, b.vy)
    });
    return;
  }

  // Deterministic skillful normal contact based on contact normal + player velocity
  const preset = SHOT_PRESETS.normal;
  const contactVx = nx * preset.horizontalScale + p.vx * preset.playerVxTransfer;
  const contactVy = Math.max(
    preset.minUpVy,
    ny * preset.baseUpVy + Math.max(0, p.vy) * preset.playerVyTransfer
  );

  b.vx = contactVx;
  b.vy = contactVy;

  const spd = Math.hypot(b.vx, b.vy);
  if (spd < BALL_MIN_HIT_SPEED) {
    const s = BALL_MIN_HIT_SPEED / (spd || 1);
    b.vx *= s;
    b.vy *= s;
  }

  b.isStrike = false;
  b.vrot = -b.vx * 1.5;
  clampBallSpeed(b);
  p.hitCooldown = HIT_COOLDOWN;
  b.lastHitBy = p.id;
  events.push({
    type: 'ball_hit',
    playerId: p.id,
    x: b.x,
    y: b.y,
    isStrike: false,
    strikeDir: null,
    validTouch: true,
    speed: Math.hypot(b.vx, b.vy)
  });
}

function resolvePlayerBallCollisions(phys, p1Input, p2Input, options, events) {
  const b = phys.ball;
  const players = [
    { p: phys.p1, inp: p1Input },
    { p: phys.p2, inp: p2Input }
  ];
  if (options.is2v2) {
    players.push({ p: phys.p1b, inp: options.p1bInput });
    players.push({ p: phys.p2b, inp: options.p2bInput });
  }

  players.sort((a, c) => {
    const da = Math.hypot(b.x - a.p.x, b.y - a.p.y);
    const dc = Math.hypot(b.x - c.p.x, b.y - c.p.y);
    return da - dc;
  });

  const minDist = PLAYER_R + BALL_R;
  for (const entry of players) {
    const { p, inp } = entry;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < minDist) {
      let nx;
      let ny;
      if (dist > 1e-5) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        nx = -p.side * 0.2;
        ny = Math.sqrt(1 - nx * nx);
      }

      b.x = p.x + nx * (minDist + 0.008);
      b.y = p.y + ny * (minDist + 0.008);

      // Re-clamp against boundary & net in case player pinned ball against them
      if (b.x < -COURT_HALF_W + BALL_R) b.x = -COURT_HALF_W + BALL_R;
      if (b.x > COURT_HALF_W - BALL_R) b.x = COURT_HALF_W - BALL_R;
      if (b.y > CEILING_Y - BALL_R) b.y = CEILING_Y - BALL_R;
      if (b.y < GROUND_Y + BALL_R) b.y = GROUND_Y + BALL_R;
      if (b.y < NET_HEIGHT - NET_TOP_R && Math.abs(b.x) < NET_HALF_W + BALL_R) {
        b.x = p.side * (NET_HALF_W + BALL_R + 0.004);
      }

      // If ball was clamped against floor/wall so player still overlaps it, push ball cleanly clear
      const rdx = b.x - p.x;
      const rdy = b.y - p.y;
      const rdist = Math.hypot(rdx, rdy);
      if (rdist < minDist - 0.01) {
        const pushDir = rdx >= 0 ? 1 : -1;
        b.y = Math.max(b.y, p.y + Math.sqrt(Math.max(0.04, minDist * minDist - rdx * rdx)) * 0.55);
        b.x = clamp(p.x + pushDir * (minDist + 0.02), -COURT_HALF_W + BALL_R, COURT_HALF_W - BALL_R);
        if (b.y < NET_HEIGHT - NET_TOP_R && Math.abs(b.x) < NET_HALF_W + BALL_R) {
          b.x = p.side * (NET_HALF_W + BALL_R + 0.01);
          b.y = Math.max(b.y, p.y + minDist * 0.85);
        }
      }

      if (p.hitCooldown <= 0) {
        applyPlayerBallHit(p, b, inp, nx, ny, options, events);
      } else {
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= vn * nx;
          b.vy -= vn * ny;
        }
      }
    }
  }
}

export function stepPhysics(phys, rawP1Input, rawP2Input, dt, options = {}) {
  const mode = options.mode === 'practice' ? 'practice' : 'match';
  const allowScoring = options.allowScoring !== false;
  const freezeBall = Boolean(options.freezeBall);
  const continuous = Boolean(options.continuous);
  const is2v2 = Boolean(options.is2v2);

  const p1Input = normalizeInput(rawP1Input);
  const p2Input = normalizeInput(rawP2Input);
  const p1bInput = is2v2 ? normalizeInput(options.p1bInput) : null;
  const p2bInput = is2v2 ? normalizeInput(options.p2bInput) : null;
  const stepOptions = { mode, allowScoring, continuous, is2v2, p1bInput, p2bInput, consumeCombo: options.consumeCombo };
  const events = [];

  if (phys.netEventCooldown > 0) phys.netEventCooldown = Math.max(0, phys.netEventCooldown - dt);
  if (phys.wallEventCooldown > 0) phys.wallEventCooldown = Math.max(0, phys.wallEventCooldown - dt);
  if (phys.groundScoreCooldown > 0) phys.groundScoreCooldown = Math.max(0, phys.groundScoreCooldown - dt);

  updatePlayer(phys.p1, p1Input, dt, events);
  updatePlayer(phys.p2, p2Input, dt, events);
  if (is2v2) {
    updatePlayer(phys.p1b, p1bInput, dt, events);
    updatePlayer(phys.p2b, p2bInput, dt, events);
    resolveTeammateCollision(phys.p1, phys.p1b);
    resolveTeammateCollision(phys.p2, phys.p2b);
  }

  if (freezeBall) {
    return events;
  }

  const b = phys.ball;
  const estSpeed = Math.hypot(b.vx, b.vy) + BALL_GRAVITY * dt;
  const travel = estSpeed * dt;
  const substeps = clamp(Math.ceil(travel / SUBSTEP_MAX_DIST), 1, MAX_SUBSTEPS);
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    const prevX = b.x;
    const prevY = b.y;

    let ay = -BALL_GRAVITY;
    if (b.comboFx) {
      b.comboFx.age += subDt;
      if (b.comboFx.archetype === 'wave_curve') {
        ay += Math.sin(b.comboFx.age * 13) * b.comboFx.curveAmp;
      } else if (b.comboFx.extraGrav > 0) {
        const onOpponentSide = (b.comboFx.ownerSide === 'left' && b.x > 0.3) ||
          (b.comboFx.ownerSide === 'right' && b.x < -0.3);
        if (onOpponentSide) {
          ay -= b.comboFx.extraGrav;
        }
      }
    }

    b.vy += ay * subDt;
    const dragFactor = Math.exp(-BALL_AIR_DRAG * subDt);
    b.vx *= dragFactor;
    b.vy *= dragFactor;
    clampBallSpeed(b);

    b.x += b.vx * subDt;
    b.y += b.vy * subDt;
    b.rot += b.vrot * subDt;

    resolveCourtAndNetCollisions(phys, prevX, prevY, stepOptions, events);
    resolvePlayerBallCollisions(phys, p1Input, p2Input, stepOptions, events);
  }

  if (events.some((ev) => ev.type === 'ball_hit' || ev.type === 'combo_hit')) {
    phys.deadBallTimer = 0;
  }

  // Anti-stuck watchdog for ball lodged atop net or wedged above ground
  const speed = Math.hypot(b.vx, b.vy);
  const aboveGround = b.y > GROUND_Y + BALL_R + 0.08;
  if (aboveGround && speed < STUCK_SPEED_EPS && (!phys.ballGroundedThisRally || mode === 'practice' || continuous)) {
    phys.stuckTimer += dt;
    if (phys.stuckTimer >= STUCK_TIME_LIMIT) {
      b.comboFx = null;
      if (Math.abs(b.x) < 0.8) {
        const pushDir = b.x < 0 ? -1 : 1;
        b.vx = pushDir * 4.2;
        b.vy = 3.8;
      } else {
        const toCenter = b.x < 0 ? 1 : -1;
        b.vx = toCenter * 4.5;
        b.vy = 4.2;
      }
      phys.stuckTimer = 0;
      events.push({ type: 'unstuck', x: b.x, y: b.y });
    }
  } else {
    phys.stuckTimer = 0;
  }

  if (continuous && mode === 'match' && allowScoring) {
    if (b.y <= GROUND_Y + BALL_R + 0.45 && speed < 3.4) {
      phys.deadBallTimer += dt;
      if (phys.deadBallTimer >= 1.1) {
        phys.deadBallTimer = 0;
        events.push({ type: 'dead_ball_reset', side: b.x < 0 ? 'left' : 'right' });
      }
    } else {
      phys.deadBallTimer = Math.max(0, phys.deadBallTimer - dt * 2.0);
    }
  }

  return events;
}
