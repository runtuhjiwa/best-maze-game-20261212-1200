// Maze carving and route-finding. A maze is a grid of cells; each cell knows
// which of its four walls stand. Generation is a recursive backtracker (long,
// winding corridors), then a few walls are knocked through ("braiding") so
// loops exist — fewer every level, so dead ends matter more as you descend.
// Iron gates are locked onto the one true path and their brass keys hidden in
// dead ends on the near side, so the route to the exit always bends through
// somewhere you would rather not have gone.

import { makeRng } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, opposite: 1 },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

/** Carve a fresh maze for `spec` from `seed`; the exit is the farthest cell from the start. */
export function generateMaze(spec, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = spec;
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const maze = { cols, rows, cells, gates: [], keys: [], flasks: [], start: { x: 0, y: rows - 1 }, exit: null, solution: [] };

  // Recursive backtracker, iterative so big mazes cannot blow the stack.
  const stack = [maze.cells[cellIndex(maze, maze.start.x, maze.start.y)]];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d += 1) {
      const nx = current.x + DIRS[d].dx;
      const ny = current.y + DIRS[d].dy;
      if (inBounds(maze, nx, ny) && !maze.cells[cellIndex(maze, nx, ny)].visited) options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const next = maze.cells[cellIndex(maze, current.x + DIRS[dir].dx, current.y + DIRS[dir].dy)];
    current.walls[dir] = false;
    next.walls[DIRS[dir].opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  braid(maze, rng, spec.braid);
  placeExit(maze);
  maze.solution = findPath(maze, maze.start, maze.exit, () => true) || [];
  placeGatesAndKeys(maze, rng, spec.gates);
  placeFlasks(maze, rng, spec.flasks);
  return maze;
}

/** Knock through a share of dead-end walls so some corridors loop back on themselves. */
function braid(maze, rng, share) {
  for (const cell of maze.cells) {
    const open = cell.walls.filter((w) => !w).length;
    if (open !== 1 || rng.next() > share) continue;
    const closed = [];
    for (let d = 0; d < 4; d += 1) {
      const nx = cell.x + DIRS[d].dx;
      const ny = cell.y + DIRS[d].dy;
      if (cell.walls[d] && inBounds(maze, nx, ny)) closed.push(d);
    }
    if (closed.length === 0) continue;
    const dir = rng.pick(closed);
    cell.walls[dir] = false;
    maze.cells[cellIndex(maze, cell.x + DIRS[dir].dx, cell.y + DIRS[dir].dy)].walls[DIRS[dir].opposite] = false;
  }
}

/** Breadth-first distances from `from`; `passable(fromCell, dir)` decides each step. */
export function distancesFrom(maze, from, passable) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    const here = maze.cells[cellIndex(maze, cell.x, cell.y)];
    for (let d = 0; d < 4; d += 1) {
      if (here.walls[d] || !passable(cell, d)) continue;
      const nx = cell.x + DIRS[d].dx;
      const ny = cell.y + DIRS[d].dy;
      if (!inBounds(maze, nx, ny) || dist[cellIndex(maze, nx, ny)] !== -1) continue;
      dist[cellIndex(maze, nx, ny)] = dist[cellIndex(maze, cell.x, cell.y)] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function placeExit(maze) {
  const dist = distancesFrom(maze, maze.start, () => true);
  let best = maze.start;
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    // Prefer far, and break ties toward the far corner from the start.
    const corner = Math.abs(cell.x - (maze.cols - 1)) + Math.abs(cell.y);
    if (d > bestDist || (d === bestDist && corner < Math.abs(best.x - (maze.cols - 1)) + Math.abs(best.y))) {
      best = cell;
      bestDist = d;
    }
  }
  maze.exit = { x: best.x, y: best.y };
  maze.solutionLength = bestDist;
}

/** The gate standing on the passage out of `cell` in direction `dir`, if any. */
export function gateOn(maze, cell, dir) {
  return maze.gates.find(
    (gate) =>
      (gate.x === cell.x && gate.y === cell.y && gate.dir === dir) ||
      (gate.x === cell.x + DIRS[dir].dx && gate.y === cell.y + DIRS[dir].dy && gate.dir === DIRS[dir].opposite),
  );
}

/**
 * Lock `count` gates onto the solution path, spread along it. Each key goes
 * to the dead end that costs the longest detour on the start side of its gate
 * (with earlier gates open), so it is always reachable before it is needed.
 */
function placeGatesAndKeys(maze, rng, count) {
  const path = maze.solution;
  if (path.length < 8) return;
  const taken = new Set([`${maze.start.x},${maze.start.y}`, `${maze.exit.x},${maze.exit.y}`]);
  for (let g = 0; g < count; g += 1) {
    const at = Math.floor(((g + 1) / (count + 1)) * (path.length - 2)) + 1;
    const from = path[at];
    const to = path[at + 1];
    const dir = DIRS.findIndex((d) => from.x + d.dx === to.x && from.y + d.dy === to.y);
    const gate = { x: from.x, y: from.y, dir, open: false, id: g };
    maze.gates.push(gate);

    // Reachable region with this gate (and any later one) shut, earlier ones open.
    const shut = new Set(maze.gates.filter((other) => other.id >= g).map((other) => other.id));
    const dist = distancesFrom(maze, maze.start, (cell, d) => {
      const on = gateOn(maze, cell, d);
      return !on || !shut.has(on.id);
    });
    const deadEnds = maze.cells.filter((cell) => {
      if (taken.has(`${cell.x},${cell.y}`)) return false;
      if (dist[cellIndex(maze, cell.x, cell.y)] < 4) return false;
      return cell.walls.filter((w) => !w).length === 1;
    });
    deadEnds.sort((a, b) => dist[cellIndex(maze, a.x, a.y)] - dist[cellIndex(maze, b.x, b.y)]);
    // A real detour, not a marathon: keys sit in the farther half of dead ends.
    const pool = deadEnds.slice(Math.floor(deadEnds.length / 2));
    const keyCell = pool.length > 0 ? rng.pick(pool) : path[Math.max(1, at - 3)];
    maze.keys.push({ x: keyCell.x, y: keyCell.y, gateId: g, taken: false });
    taken.add(`${keyCell.x},${keyCell.y}`);
  }
}

/** Oil flasks wait in dead ends too — the wrong turn that pays a little back. */
function placeFlasks(maze, rng, count) {
  const taken = new Set([
    `${maze.start.x},${maze.start.y}`,
    `${maze.exit.x},${maze.exit.y}`,
    ...maze.keys.map((key) => `${key.x},${key.y}`),
  ]);
  const deadEnds = maze.cells.filter(
    (cell) => !taken.has(`${cell.x},${cell.y}`) && cell.walls.filter((w) => !w).length === 1,
  );
  rng.shuffle(deadEnds);
  for (const cell of deadEnds.slice(0, count)) {
    maze.flasks.push({ x: cell.x, y: cell.y, taken: false });
  }
}

/**
 * A* over cells. `gateCost(gate)` prices stepping through a shut gate
 * (Infinity forbids it), so click-to-walk can plan through a gate only when
 * the player holds its key. Returns the cell list, start first, or null.
 */
export function findPath(maze, from, to, gateCost) {
  const open = [{ x: from.x, y: from.y, g: 0, f: 0, parent: null }];
  const best = new Map([[`${from.x},${from.y}`, 0]]);
  const heuristic = (x, y) => Math.abs(x - to.x) + Math.abs(y - to.y);
  while (open.length > 0) {
    let pick = 0;
    for (let i = 1; i < open.length; i += 1) if (open[i].f < open[pick].f) pick = i;
    const node = open.splice(pick, 1)[0];
    if (node.x === to.x && node.y === to.y) {
      const path = [];
      for (let step = node; step; step = step.parent) path.push({ x: step.x, y: step.y });
      return path.reverse();
    }
    const cell = maze.cells[cellIndex(maze, node.x, node.y)];
    for (let d = 0; d < 4; d += 1) {
      if (cell.walls[d]) continue;
      const nx = node.x + DIRS[d].dx;
      const ny = node.y + DIRS[d].dy;
      if (!inBounds(maze, nx, ny)) continue;
      const gate = gateOn(maze, node, d);
      const extra = gate && !gate.open ? gateCost(gate) : 0;
      if (!Number.isFinite(extra)) continue;
      const g = node.g + 1 + extra;
      const key = `${nx},${ny}`;
      if (best.has(key) && best.get(key) <= g) continue;
      best.set(key, g);
      open.push({ x: nx, y: ny, g, f: g + heuristic(nx, ny), parent: node });
    }
  }
  return null;
}
