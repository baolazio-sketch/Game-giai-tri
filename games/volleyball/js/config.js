export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DT = 0.05;

export const COURT_HALF_W = 8.4;
export const GROUND_Y = 0;
export const CEILING_Y = 10.6;
export const NET_HEIGHT = 2.55;
export const NET_HALF_W = 0.16;
export const NET_TOP_R = 0.16;

// Invariant physics hitboxes (completely independent of visual animation frames or skins)
export const PLAYER_R = 0.72;
export const BALL_R = 0.79;

// Player movement & jump physics
export const PLAYER_MAX_SPEED = 8.4;
export const PLAYER_ACCEL = 68;
export const PLAYER_DECEL = 62;
export const PLAYER_AIR_ACCEL = 44;
export const PLAYER_GRAVITY = 34;
export const PLAYER_FAST_FALL_MUL = 1.35;
export const JUMP_VELOCITY = 13.8;
export const JUMP_BUFFER = 0.09;
export const COYOTE_TIME = 0.06;

// Dive / save move
export const DIVE_SPEED = 12.2;
export const DIVE_JUMP_VY = 4.4;
export const DIVE_DURATION = 0.25;
export const DIVE_RECOVERY = 0.10;
export const DIVE_COOLDOWN = 0.65;

// Ball physics & swept substep collision
export const BALL_GRAVITY = 19.5;
export const BALL_AIR_DRAG = 0.06;
export const BALL_MAX_SPEED = 20.5;
export const BALL_MIN_HIT_SPEED = 7.2;
export const WALL_RESTITUTION = 0.88;
export const CEILING_RESTITUTION = 0.82;
export const NET_RESTITUTION = 0.80;
export const PRACTICE_GROUND_RESTITUTION = 0.78;
export const HIT_COOLDOWN = 0.11;
export const SUBSTEP_MAX_DIST = 0.17; // <= BALL_R * 0.20
export const MAX_SUBSTEPS = 8;

// Anti-stuck recovery
export const STUCK_SPEED_EPS = 0.38;
export const STUCK_TIME_LIMIT = 0.55;

// Match rules & timing
export const WIN_SCORE_OPTIONS = [5, 10, 15];
export const DEFAULT_WIN_SCORE = 5;
export const RALLY_RULES = ['classic', 'continuous'];
export const DEFAULT_RALLY_RULE = 'classic';
export const CONTINUOUS_MATCH_DURATION = 90;
export const AIR_STRIKE_POWER_MUL = 1.16;
export const AIR_COMBO_POWER_MUL = 1.15;
export const SERVE_READY_DURATION = 0.55;
export const POINT_CELEBRATION_DURATION = 1.25;
export const PLAYER_SPAWN_X = 5.6;
export const SERVE_X = 4.0;
export const SERVE_Y = 6.0;

// Combo system
export const COMBO_MAX_ENERGY = 10;
export const COMBO_CHARGE_WINDOW = 2.6;
export const COMBO_MIN_TOUCH_GAP = 0.12;

// AFK system
export const AFK_WARN_SECONDS = 7.0;
export const AFK_FORFEIT_SECONDS = 10.0;

// AI difficulties
export const AI_DIFFICULTIES = ['easy', 'normal', 'hard'];
export const DEFAULT_AI_DIFFICULTY = 'normal';

// Isolated local storage key (settings only, zero personal data or cookies)
export const STORAGE_KEY = 'arcade_volleyball_v1_settings';

// Deterministic shot presets (no uncontrolled randomness)
export const SHOT_PRESETS = {
  normal: {
    horizontalScale: 10.6,
    minUpVy: 8.8,
    baseUpVy: 9.8,
    playerVxTransfer: 0.36,
    playerVyTransfer: 0.20
  },
  strikeDown: {
    vx: 15.6,
    airVy: -6.4,
    groundVy: 5.6,
    airThreshold: 0.42
  },
  strikeForward: {
    vx: 14.4,
    airVy: 2.2,
    groundVy: 7.8,
    airThreshold: 0.42
  },
  strikeUp: {
    vx: 7.2,
    vy: 14.6
  },
  strikeNeutral: {
    vx: 11.8,
    airVy: 4.4,
    groundVy: 10.4,
    airThreshold: 0.42
  }
};

// Single source of truth for the Colyseus online server URL.
// When deploying to Render, change ONLY this line (e.g. 'wss://your-service.onrender.com').
// Phòng online cố định (máy chủ và game dùng chung)
export const FIXED_ROOM_CODE = 'BAONGO';
export const COLYSEUS_SERVER_URL = 'wss://game-giai-tri-1.onrender.com';
