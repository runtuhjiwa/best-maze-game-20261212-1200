// Gloam Lantern — every tuning number and colour in one place, so the other
// modules read as rules and drawing, not magic numbers.

export const CELL = 44;               // world pixels per maze cell
export const WALL = 10;               // wall thickness in world pixels
export const PLAYER_RADIUS = 13;
export const PLAYER_SPEED = 3.35;     // cells per second, walking
export const SPRINT_MULTIPLIER = 1.55;
export const TURN_SMOOTHING = 14;     // velocity lerp rate, per second

export const OIL_MAX = 100;
export const OIL_PER_SECOND = 0.62;   // the lantern always burns: dithering costs
export const OIL_SPRINT_MULTIPLIER = 2.3;
export const OIL_FLASK = 34;          // what one found flask pours back in
export const OIL_LOW = 24;            // below this the light shrinks and warns
export const LIGHT_CELLS = 3.9;       // lantern radius at full oil, in cells
export const LIGHT_CELLS_LOW = 2.0;   // ...and sputtering near empty

export const CHALK_PER_LEVEL = 14;    // marks for dead ends you refuse to repeat
export const SCORE_EXIT = 1000;
export const SCORE_PER_OIL = 6;
export const SCORE_PER_EXPLORED = 4;  // per percent of the map filled in
export const SCORE_PER_SECOND_UNDER_PAR = 9;

/** Palette: a night garden of slate stone, moss, amber lantern light and a moon-cyan exit. */
export const COLOURS = {
  night: '#0a0e1a',
  floorA: '#1d2a3d',
  floorB: '#182435',
  floorLine: '#0d1420',
  moss: '#2c4a3a',
  wallTop: '#5a708c',
  wallFace: '#3a4d66',
  wallEdge: '#7d97b5',
  wallShadow: 'rgba(4, 7, 14, 0.55)',
  memory: 'rgba(94, 234, 212, 0.16)',   // explored walls remembered through the dark
  memoryLine: 'rgba(94, 234, 212, 0.22)',
  amber: '#fbbf24',
  amberDeep: '#d97706',
  cloak: '#b45309',
  cloakDark: '#92400e',
  skin: '#fcd9b8',
  exit: '#67e8f9',
  exitDeep: '#0e7490',
  key: '#fde047',
  gate: '#94a3b8',
  gateDark: '#475569',
  flask: '#fb923c',
  chalk: '#f8fafc',
  ink: '#e7edf7',
  inkDim: '#9db2cc',
  panel: 'rgba(10, 16, 30, 0.82)',
  panelEdge: 'rgba(251, 191, 36, 0.35)',
  danger: '#f87171',
  good: '#4ade80',
};

/**
 * The climb: each depth is a bigger maze with more iron gates between you and
 * the moon gate, keys hidden further off the true path, and less oil per step
 * of the shortest route — harder for a reason, not just larger.
 */
export function levelSpec(level) {
  const cols = Math.min(13 + (level - 1) * 3, 31);
  const rows = Math.min(9 + (level - 1) * 2, 19);
  const gates = level <= 2 ? 1 : level <= 4 ? 2 : 3;
  const braid = Math.max(0.04, 0.16 - level * 0.015); // loops get rarer: dead ends bite
  const oilStart = Math.max(64, 102 - level * 5);     // you descend with a thinner flame
  const oilDrain = OIL_PER_SECOND * (1 + (level - 1) * 0.05);
  const flasks = 2 + Math.floor(level / 2);
  return { level, cols, rows, gates, braid, oilStart, oilDrain, flasks };
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
