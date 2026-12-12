// Staged screenshot scenes behind ?shot=cover|title|deep|cleared. Each one
// plays the real rules forward with the click-to-walk autopilot — fetching
// keys, opening gates, burning oil, filling the map — so the frame is what a
// real run looks like at that moment, and the same seed always gives it back.

import { SCREEN_CLEARED, SCREEN_PLAY, SCREEN_TITLE } from './hud.js';

const DT = 1 / 60;

/** Walk the autopilot to a cell, optionally sprinting, for at most `budget` seconds. */
function walk(world, target, { sprint = false, budget = 240 } = {}) {
  if (!target || !world.walkTo(target)) return;
  let elapsed = 0;
  while (world.path.length > 0 && elapsed < budget && !world.finished && !world.dead) {
    world.update(DT, { x: 0, y: 0, sprint });
    elapsed += DT;
  }
}

/** Walk toward a cell but stop after `seconds`, mid-corridor, mid-run. */
function walkFor(world, target, seconds, sprint = false) {
  walk(world, target, { sprint, budget: seconds });
}

/** Walk toward a cell until `stop(world)` says the frame is right. */
function walkUntil(world, target, stop, sprint = false) {
  if (!target || !world.walkTo(target)) return;
  let elapsed = 0;
  while (world.path.length > 0 && elapsed < 240 && !world.finished && !world.dead && !stop(world)) {
    world.update(DT, { x: 0, y: 0, sprint });
    elapsed += DT;
  }
  world.path = [];
  world.pathTarget = null;
}

/** Distance from the player to a gate's iron bars. */
function gateDistance(world, gate) {
  const gx = gate.x + 0.5 + [0, 0.5, 0, -0.5][gate.dir];
  const gy = gate.y + 0.5 + [-0.5, 0, 0.5, 0][gate.dir];
  return Math.hypot(world.player.x - gx, world.player.y - gy);
}

function chalkSomeDeadEnds(world, count) {
  const marks = [];
  for (const key of world.explored) {
    const [x, y] = key.split(',').map(Number);
    const cell = world.maze.cells[y * world.maze.cols + x];
    if (cell.walls.filter((w) => !w).length === 1) marks.push(key);
  }
  for (const mark of marks.slice(0, count)) {
    if (world.chalk > 0 && !world.chalkMarks.has(mark)) {
      world.chalkMarks.add(mark);
      world.chalk -= 1;
    }
  }
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world, seed) {
  if (name === 'title') {
    world.startLevel(1, seed);
    walk(world, world.maze.keys[0]);
    walkFor(world, world.maze.exit, 6);
    return SCREEN_TITLE;
  }
  if (name === 'deep') {
    world.totalScore = 3410;
    world.bestDepth = 4;
    world.startLevel(5, seed);
    walk(world, world.maze.keys[0], { sprint: true });
    walk(world, world.maze.keys[1], { sprint: true });
    // Sprinting burns oil twice as fast: stop with the flame sputtering,
    // a locked gate ahead and the third key still somewhere in the dark.
    walkUntil(world, world.maze.exit, (w) => w.oil <= 21, true);
    chalkSomeDeadEnds(world, 5);
    world.say('Oil is thin down here. The flask in that dead end is worth the detour.');
    return SCREEN_PLAY;
  }
  if (name === 'cleared') {
    world.startLevel(2, seed);
    walk(world, world.maze.keys[0]);
    walk(world, world.maze.exit);
    // Let the fireflies burst and settle into the frame.
    for (let i = 0; i < 26; i += 1) world.update(DT, { x: 0, y: 0, sprint: false });
    return SCREEN_CLEARED;
  }
  // Cover: mid-run on depth 3 — first key fetched from its dead end, walking
  // up to the locked iron gate it opens, map filling, oil visibly spent.
  // The most complete-looking frame of the game.
  world.totalScore = 1875;
  world.bestDepth = 2;
  world.startLevel(3, seed);
  walk(world, world.maze.keys[0]);
  walk(world, world.maze.keys[1]);
  const gate = world.maze.gates[1] || world.maze.gates[0];
  walkUntil(world, world.maze.exit, (w) => gateDistance(w, gate) <= 2.3);
  chalkSomeDeadEnds(world, 3);
  world.say('Chalk marks the dead ends. The key turns in that gate.');
  return SCREEN_PLAY;
}
