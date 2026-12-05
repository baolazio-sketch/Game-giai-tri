import { Schema, defineTypes } from '@colyseus/schema';

export class PlayerState extends Schema {
  constructor() {
    super();
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.diveTimer = 0;
    this.diveDir = 0;
    this.facing = 1;
  }
}

defineTypes(PlayerState, {
  x: 'float32',
  y: 'float32',
  vx: 'float32',
  vy: 'float32',
  onGround: 'boolean',
  diveTimer: 'float32',
  diveDir: 'int8',
  facing: 'int8'
});

export class BallState extends Schema {
  constructor() {
    super();
    this.x = -4;
    this.y = 6;
    this.vx = 0;
    this.vy = 0;
    this.rot = 0;
    this.isStrike = false;
    this.comboArchetype = '';
    this.comboColorPrimary = '';
    this.comboColorSecondary = '';
    this.comboOwnerSide = '';
    this.comboAge = 0;
  }
}

defineTypes(BallState, {
  x: 'float32',
  y: 'float32',
  vx: 'float32',
  vy: 'float32',
  rot: 'float32',
  isStrike: 'boolean',
  comboArchetype: 'string',
  comboColorPrimary: 'string',
  comboColorSecondary: 'string',
  comboOwnerSide: 'string',
  comboAge: 'float32'
});

export class VolleyballState extends Schema {
  constructor() {
    super();
    this.roomCode = '';
    this.hostSessionId = '';
    this.guestSessionId = '';
    this.mode = 'p2p';
    this.difficulty = 'normal';
    this.rallyRule = 'classic';
    this.leftCharId = 'sparky';
    this.left2CharId = 'robo_blue';
    this.rightCharId = 'blaze';
    this.right2CharId = 'snow_bear';
    this.arenaId = 'beach';
    this.ballId = 'cartoon';
    this.phase = 'menu';
    this.lastPointWinner = '';
    this.serveSide = 'left';
    this.winner = '';
    this.winReason = '';

    this.paused = false;
    this.afkLeftWarned = false;
    this.afkLeft2Warned = false;
    this.afkRightWarned = false;

    this.winScore = 5;
    this.continuousDuration = 90;
    this.matchTime = 0;
    this.scoreLeft = 0;
    this.scoreRight = 0;
    this.rallyCount = 0;
    this.bestRally = 0;

    this.ceLeft = 0;
    this.ceLeft2 = 0;
    this.ceRight = 0;
    this.ceRight2 = 0;
    this.ccLeft = 0;
    this.ccLeft2 = 0;
    this.ccRight = 0;
    this.ccRight2 = 0;

    this.afkLeftTimer = 0;
    this.afkLeft2Timer = 0;
    this.afkRightTimer = 0;
    this.tick = 0;

    this.p1 = new PlayerState();
    this.p1b = new PlayerState();
    this.p2 = new PlayerState();
    this.p2b = new PlayerState();
    this.ball = new BallState();
  }
}

defineTypes(VolleyballState, {
  roomCode: 'string',
  hostSessionId: 'string',
  guestSessionId: 'string',
  mode: 'string',
  difficulty: 'string',
  rallyRule: 'string',
  leftCharId: 'string',
  left2CharId: 'string',
  rightCharId: 'string',
  right2CharId: 'string',
  arenaId: 'string',
  ballId: 'string',
  phase: 'string',
  lastPointWinner: 'string',
  serveSide: 'string',
  winner: 'string',
  winReason: 'string',

  paused: 'boolean',
  afkLeftWarned: 'boolean',
  afkLeft2Warned: 'boolean',
  afkRightWarned: 'boolean',

  winScore: 'uint8',
  continuousDuration: 'uint16',
  matchTime: 'float32',
  scoreLeft: 'uint8',
  scoreRight: 'uint8',
  rallyCount: 'uint16',
  bestRally: 'uint16',

  ceLeft: 'uint8',
  ceLeft2: 'uint8',
  ceRight: 'uint8',
  ceRight2: 'uint8',
  ccLeft: 'float32',
  ccLeft2: 'float32',
  ccRight: 'float32',
  ccRight2: 'float32',

  afkLeftTimer: 'float32',
  afkLeft2Timer: 'float32',
  afkRightTimer: 'float32',
  tick: 'uint32',

  p1: PlayerState,
  p1b: PlayerState,
  p2: PlayerState,
  p2b: PlayerState,
  ball: BallState
});
