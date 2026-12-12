// The Cartographer's Descent — configuration: field, floors, palette, scores.
// All numbers here are load-bearing: the autopilot wins on them, so tune with care.
export const FIELD = { width: 1280, height: 480 };
export const STEP = 1 / 60;
export const MAX_FRAME = 0.25;

export const MAZE = {
  cols: 27,
  rows: 13,
  cell: 30,
  originX: 239,
  originY: 45,
};

// Wall bits: N=1 E=2 S=4 W=8.
export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { dx: 0, dy: -1, bit: WALL.N, opp: WALL.S },
  { dx: 1, dy: 0, bit: WALL.E, opp: WALL.W },
  { dx: 0, dy: 1, bit: WALL.S, opp: WALL.N },
  { dx: -1, dy: 0, bit: WALL.W, opp: WALL.E },
];

export const LAYOUT = {
  topBar: { y: 0, h: 40 },
  leftPanel: { x: 0, w: 232, y: 40, h: 400 },
  rightPanel: { x: 1048, w: 232, y: 40, h: 400 },
  bottomStrip: { y: 440, h: 40 },
  minimap: { x: 16, y: 218, cell: 7 },
};

export const PLAYER = {
  speed: 6.5, // cells per second — a receding wraith at 7 outruns this
  radius: 10,
  invulnerableSeconds: 1.4,
};

export const WRAITH = {
  patrolSpeed: 1.5, // cells per second
  recedeSpeed: 7, // cells per second — faster than the player, on purpose
  recedeRadius: 4, // Manhattan cells: closer than this and it backs away
  straightBias: 0.6, // patrol prefers to keep going straight
  minRespawnSteps: 10, // steps away from the player when it dissolves
};

export const START_HP = 3;
export const TOTAL_SECRETS = 12;

export const SCORE = {
  key: 100,
  secret: 150,
  floorBonus: 500,
  perSecondLeft: 10,
};

export const FLOORS = [
  {
    name: 'SUNLIT GALLERIES',
    par: 180,
    keys: 1,
    wraiths: 2,
    secrets: 4,
    sight: 4,
    seed: 120712,
    mood: 'bright',
  },
  {
    name: 'THE DROWNED STACKS',
    par: 180,
    keys: 2,
    wraiths: 3,
    secrets: 4,
    sight: 4,
    seed: 120713,
    mood: 'teal',
  },
  {
    name: 'THE LANTERN DEEP',
    par: 210,
    keys: 3,
    wraiths: 4,
    secrets: 4,
    sight: 3,
    seed: 120714,
    mood: 'dark',
  },
];

export const PALETTE = {
  backdrop: '#0b1e24',
  panel: '#122e35',
  edge: '#2a4a52',
  parchment: '#f2e3c0',
  text: '#eef1f5',
  muted: '#93a8a4',
  gold: '#e8a33d',
  teal: '#2fae9e',
  tealDark: '#1d7a6e',
  coral: '#e5534b',
  wall: '#3d6b74',
  floor: '#16323a',
  floorSeen: '#1d424c',
  floorDark: '#08161b',
  unseen: '#050f13',
  exit: '#ffd76a',
  wraith: '#b678f0',
  lantern: '#ffb347',
};

export const FONT = {
  title: 'bold 19px Georgia, serif',
  small: '12px Georgia, serif',
  tiny: '10px Georgia, serif',
  body: '11px Georgia, serif',
  big: 'bold 30px Georgia, serif',
  banner: 'bold 26px Georgia, serif',
};

export const BEST_KEY = 'cartographers-descent.best';
export const OPERATOR = 'IRA VOSS';
export const GAME_TITLE = "The Cartographer's Descent";
