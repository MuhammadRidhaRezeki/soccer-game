// Harbor Lights FC — tuning constants and team identities.
// One place for every number a designer would want to tweak: pitch size, match
// length, player speeds, stamina costs and ball physics.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch sits inside the stands; goals sit on the left and right ends.
export const PITCH = {
  x: 96,
  y: 84,
  w: 1088,
  h: 552,
  goalDepth: 34,
  goalHalf: 66,
  boxDepth: 132,
  boxHalf: 190,
  sixYardDepth: 52,
  sixYardHalf: 104,
  spotOffset: 92,
  centerRadius: 78,
};

export const MATCH_SECONDS = 180; // a full match lasts three minutes of play
export const HALF_SECONDS = MATCH_SECONDS / 2;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'HARBOR LIGHTS',
    short: 'HAR',
    shirt: '#0ea5b7',
    shirtDark: '#0b7d8c',
    shorts: '#f4f1e6',
    socks: '#0ea5b7',
    attack: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'CORAL ROVERS',
    short: 'COR',
    shirt: '#e2574c',
    shirtDark: '#b23a31',
    shorts: '#20242e',
    socks: '#e2574c',
    attack: -1, // attacks the left-hand goal
  },
};

// Five a side: a keeper and four outfield players per team.
export const SQUADS = {
  home: ['Juno Field', 'Mara Voss', 'Iko Tan', 'Sena Park', 'Rafi Dale'],
  away: ['Pip Marlowe', 'Tess Okafor', 'Bram Kett', 'Lena Voss', 'Noor Hale'],
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 168,
  sprintSpeed: 252,
  accel: 1500,
  friction: 6.5,
  trapRadius: 26,
  kickCooldown: 0.35,
};

export const STAMINA = {
  max: 100,
  sprintDrain: 26, // per second while sprinting
  recover: 13, // per second while not sprinting
  tiredBelow: 25, // under this, speed and shot power fall off
  tiredSpeed: 0.74,
  tiredShot: 0.82,
};

export const BALL = {
  radius: 8,
  groundFriction: 1.35, // per second, exponential
  airDrag: 0.35,
  gravity: 980, // pulls the ball's height back down
  bounce: 0.55, // height velocity kept on each bounce
  maxShotSpeed: 780,
  passSpeed: 460,
  dribblePush: 26, // how far ahead of a dribbling carrier the ball sits
};

export const AI = {
  pressRadius: 210, // an opponent this close to the carrier starts pressing
  shootRange: 330, // carrier inside this of the goal will try a shot
  passUnderPressure: 120, // a pressed carrier passes instead of dribbling
  keeperRush: 150, // ball this close to the goal line wakes the keeper
  reaction: 0.22, // seconds between AI decisions
};

export const CROWD = {
  rows: 5,
  perRow: 96,
  cheerSeconds: 2.6,
};
