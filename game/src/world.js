// The run itself: where the lantern-bearer stands, how much oil is left, what
// the map has filled in, and what a wrong turn costs. Pure state and rules —
// no canvas, no DOM — so the screenshot scenes can play it forward headlessly
// and the same seed always produces the same run.

import {
  CHALK_PER_LEVEL, OIL_FLASK, OIL_MAX, OIL_PER_SECOND, OIL_SPRINT_MULTIPLIER,
  PLAYER_RADIUS, CELL, PLAYER_SPEED, SPRINT_MULTIPLIER, TURN_SMOOTHING,
  SCORE_EXIT, SCORE_PER_EXPLORED, SCORE_PER_OIL, SCORE_PER_SECOND_UNDER_PAR,
} from './config.js';
import { DIRS, cellIndex, findPath, gateOn, generateMaze, inBounds } from './maze.js';
import { levelSpec } from './config.js';

const RADIUS = PLAYER_RADIUS / CELL;
const WALL_HALF = 0.115;

export class World {
  constructor() {
    this.level = 1;
    this.totalScore = 0;
    this.bestDepth = 0;
    this.startLevel(1, 1);
  }

  /** Fresh maze for `level` from `seed`; oil is budgeted against the true route. */
  startLevel(level, seed) {
    this.level = level;
    this.spec = levelSpec(level);
    this.maze = generateMaze(this.spec, seed + level * 7919);
    this.parSteps = this.maze.solutionLength + this.maze.keys.length * 14;
    this.oil = this.spec.oilStart;
    this.oilBudget = this.oil;
    this.player = {
      x: this.maze.start.x + 0.5,
      y: this.maze.start.y + 0.5,
      vx: 0, vy: 0, facing: 1, stride: 0, moving: false, sprinting: false,
    };
    this.cell = { ...this.maze.start };
    this.keysHeld = 0;
    this.chalk = CHALK_PER_LEVEL;
    this.chalkMarks = new Set();
    this.explored = new Set();
    this.steps = 0;
    this.time = 0;
    this.started = false;
    this.finished = false;
    this.dead = false;
    this.path = [];
    this.pathTarget = null;
    this.particles = [];
    this.floaters = [];
    this.hint = '';
    this.hintUntil = 0;
    this.bumpCooldown = 0;
    this.stepDistance = 0;
    this.scoreBreakdown = null;
    this.revealAround();
  }

  get exploredPercent() {
    return Math.round((100 * this.explored.size) / (this.maze.cols * this.maze.rows));
  }

  /** The map fills along corridors the lantern light can actually reach. */
  revealAround() {
    const seen = new Set([`${this.cell.x},${this.cell.y}`]);
    let frontier = [this.cell];
    for (let depth = 0; depth < 2; depth += 1) {
      const next = [];
      for (const cell of frontier) {
        const here = this.maze.cells[cellIndex(this.maze, cell.x, cell.y)];
        for (let d = 0; d < 4; d += 1) {
          if (here.walls[d]) continue;
          const nx = cell.x + DIRS[d].dx;
          const ny = cell.y + DIRS[d].dy;
          const key = `${nx},${ny}`;
          if (!inBounds(this.maze, nx, ny) || seen.has(key)) continue;
          seen.add(key);
          next.push({ x: nx, y: ny });
        }
      }
      frontier = next;
    }
    for (const key of seen) this.explored.add(key);
  }

  /** Click-to-walk: plan a route, pricing shut gates at one held key each. */
  walkTo(cell) {
    if (this.finished || this.dead) return false;
    const path = findPath(this.maze, this.cell, cell, () => (this.keysHeld > 0 ? 6 : Infinity));
    if (!path || path.length < 2) return false;
    this.path = path.slice(1);
    this.pathTarget = cell;
    return true;
  }

  /** Chalk an X on the current cell — a dead end you will not pay for twice. */
  markChalk() {
    const key = `${this.cell.x},${this.cell.y}`;
    if (this.chalkMarks.has(key)) {
      this.chalkMarks.delete(key);
      this.chalk += 1;
      return 'chalk-off';
    }
    if (this.chalk <= 0) return null;
    this.chalkMarks.add(key);
    this.chalk -= 1;
    return 'chalk';
  }

  /**
   * Advance the run. `input` is {x, y, sprint} from the keys; a click path
   * steers when no key is held. Returns event names for sound and effects.
   */
  update(dt, input) {
    const events = [];
    if (this.finished || this.dead) {
      this.updateParticles(dt);
      return events;
    }
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

    let wantX = input.x;
    let wantY = input.y;
    if (wantX !== 0 || wantY !== 0) {
      this.path = [];
      this.pathTarget = null;
    } else if (this.path.length > 0) {
      const target = this.path[0];
      const dx = target.x + 0.5 - this.player.x;
      const dy = target.y + 0.5 - this.player.y;
      if (Math.hypot(dx, dy) < 0.09) {
        this.path.shift();
        if (this.path.length === 0) this.pathTarget = null;
      } else {
        wantX = dx;
        wantY = dy;
      }
    }

    const length = Math.hypot(wantX, wantY);
    const sprinting = input.sprint && length > 0;
    const speed = PLAYER_SPEED * (sprinting ? SPRINT_MULTIPLIER : 1);
    const goalX = length > 0 ? (wantX / length) * speed : 0;
    const goalY = length > 0 ? (wantY / length) * speed : 0;
    const blend = 1 - Math.exp(-TURN_SMOOTHING * dt);
    this.player.vx += (goalX - this.player.vx) * blend;
    this.player.vy += (goalY - this.player.vy) * blend;
    this.player.sprinting = sprinting;
    this.player.moving = Math.hypot(this.player.vx, this.player.vy) > 0.25;
    if (Math.abs(this.player.vx) > 0.2) this.player.facing = Math.sign(this.player.vx);

    const beforeX = this.player.x;
    const beforeY = this.player.y;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    const bumped = this.collide();
    if (bumped && length > 0 && this.bumpCooldown === 0) {
      events.push('bump');
      this.bumpCooldown = 0.35;
    }

    const travelled = Math.hypot(this.player.x - beforeX, this.player.y - beforeY);
    this.player.stride += travelled;
    this.stepDistance += travelled;
    if (this.stepDistance > 0.52 && this.player.moving) {
      this.stepDistance = 0;
      events.push('step');
      this.spawnDust();
    }

    if (this.started || length > 0) {
      this.started = true;
      this.time += dt;
      this.oil -= this.spec.oilDrain * (sprinting ? OIL_SPRINT_MULTIPLIER : 1) * dt;
      if (this.oil <= 0) {
        this.oil = 0;
        this.dead = true;
        events.push('dark');
      }
    }

    const cellX = Math.floor(this.player.x);
    const cellY = Math.floor(this.player.y);
    if (cellX !== this.cell.x || cellY !== this.cell.y) {
      this.cell = { x: cellX, y: cellY };
      this.steps += 1;
      this.revealAround();
    }

    this.collect(events);
    this.tryGates(events);

    const exit = this.maze.exit;
    if (Math.hypot(this.player.x - (exit.x + 0.5), this.player.y - (exit.y + 0.5)) < 0.46) {
      this.finished = true;
      this.bestDepth = Math.max(this.bestDepth, this.level);
      this.scoreBreakdown = this.scoreRun();
      this.totalScore += this.scoreBreakdown.total;
      events.push('win');
      this.spawnFireflies();
    }

    this.updateParticles(dt);
    return events;
  }

  /** Keys and flasks are picked up by walking over them. */
  collect(events) {
    for (const key of this.maze.keys) {
      if (key.taken) continue;
      if (Math.hypot(this.player.x - (key.x + 0.5), this.player.y - (key.y + 0.5)) < 0.5) {
        key.taken = true;
        this.keysHeld += 1;
        events.push('key');
        this.floaters.push({ x: key.x + 0.5, y: key.y + 0.2, text: 'BRASS KEY', life: 1.4, colour: '#fde047' });
        this.say('A brass key. Somewhere, an iron gate is waiting.');
      }
    }
    for (const flask of this.maze.flasks) {
      if (flask.taken) continue;
      if (Math.hypot(this.player.x - (flask.x + 0.5), this.player.y - (flask.y + 0.5)) < 0.5) {
        flask.taken = true;
        this.oil = Math.min(OIL_MAX, this.oil + OIL_FLASK);
        events.push('flask');
        this.floaters.push({ x: flask.x + 0.5, y: flask.y + 0.2, text: `+${OIL_FLASK} OIL`, life: 1.4, colour: '#fb923c' });
      }
    }
  }

  /** Standing at a shut gate with a key spends the key and swings it open. */
  tryGates(events) {
    for (const gate of this.maze.gates) {
      if (gate.open) continue;
      const gateX = gate.x + 0.5 + DIRS[gate.dir].dx * 0.5;
      const gateY = gate.y + 0.5 + DIRS[gate.dir].dy * 0.5;
      if (Math.hypot(this.player.x - gateX, this.player.y - gateY) > 0.72) continue;
      if (this.keysHeld > 0) {
        gate.open = true;
        this.keysHeld -= 1;
        events.push('gate');
        this.floaters.push({ x: gateX, y: gateY - 0.3, text: 'GATE OPEN', life: 1.6, colour: '#67e8f9' });
        this.say('The key turns. The way deeper is open.');
        if (this.pathTarget) this.walkTo(this.pathTarget);
      } else if (this.bumpCooldown === 0) {
        events.push('locked');
        this.bumpCooldown = 0.6;
        this.say('Iron gate, locked. Its brass key hides in a dead end.');
      }
    }
  }

  say(text) {
    this.hint = text;
    this.hintUntil = this.time + 4.5;
  }

  /** Push the player's circle out of every nearby wall segment and shut gate. */
  collide() {
    let bumped = false;
    for (let pass = 0; pass < 2; pass += 1) {
      const cx = Math.floor(this.player.x);
      const cy = Math.floor(this.player.y);
      for (let y = cy - 1; y <= cy + 1; y += 1) {
        for (let x = cx - 1; x <= cx + 1; x += 1) {
          if (!inBounds(this.maze, x, y)) continue;
          const cell = this.maze.cells[cellIndex(this.maze, x, y)];
          for (let d = 0; d < 4; d += 1) {
            const gate = gateOn(this.maze, cell, d);
            const blocked = cell.walls[d] || (gate && !gate.open);
            if (!blocked) continue;
            // Only the north and west edges of each cell, plus the far border,
            // so every wall is resolved once.
            if (d === 1 && x + 1 < this.maze.cols) continue;
            if (d === 2 && y + 1 < this.maze.rows) continue;
            const horizontal = d === 0 || d === 2;
            const edgeY = d === 0 ? y : y + 1;
            const edgeX = d === 3 ? x : x + 1;
            const a = horizontal ? { x, y: edgeY } : { x: edgeX, y };
            const b = horizontal ? { x: x + 1, y: edgeY } : { x: edgeX, y: y + 1 };
            if (this.pushOutOfSegment(a, b)) bumped = true;
          }
        }
      }
    }
    this.player.x = Math.min(this.maze.cols - RADIUS, Math.max(RADIUS, this.player.x));
    this.player.y = Math.min(this.maze.rows - RADIUS, Math.max(RADIUS, this.player.y));
    return bumped;
  }

  pushOutOfSegment(a, b) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((this.player.x - a.x) * abx + (this.player.y - a.y) * aby) / (abx * abx + aby * aby)));
    const nearX = a.x + abx * t;
    const nearY = a.y + aby * t;
    const dx = this.player.x - nearX;
    const dy = this.player.y - nearY;
    const dist = Math.hypot(dx, dy);
    const min = RADIUS + WALL_HALF;
    if (dist >= min || dist === 0) return false;
    this.player.x = nearX + (dx / dist) * min;
    this.player.y = nearY + (dy / dist) * min;
    return true;
  }

  scoreRun() {
    const parSeconds = (this.parSteps / PLAYER_SPEED) * 1.45;
    const timeBonus = Math.max(0, Math.round((parSeconds - this.time) * SCORE_PER_SECOND_UNDER_PAR));
    const oilBonus = Math.round(this.oil * SCORE_PER_OIL);
    const mapBonus = this.exploredPercent * SCORE_PER_EXPLORED;
    return {
      exit: SCORE_EXIT,
      timeBonus,
      oilBonus,
      mapBonus,
      total: SCORE_EXIT + timeBonus + oilBonus + mapBonus,
      parSeconds: Math.round(parSeconds),
    };
  }

  spawnDust() {
    this.particles.push({
      x: this.player.x, y: this.player.y + 0.28,
      vx: (Math.random() - 0.5) * 0.3, vy: -0.12 - Math.random() * 0.2,
      life: 0.55, maxLife: 0.55, size: 0.05 + Math.random() * 0.05, colour: '214, 196, 160',
    });
  }

  spawnFireflies() {
    for (let i = 0; i < 90; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.4 + Math.random() * 1.6;
      this.particles.push({
        x: this.maze.exit.x + 0.5, y: this.maze.exit.y + 0.5,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.5,
        life: 1.6 + Math.random() * 1.8, maxLife: 3.4,
        size: 0.04 + Math.random() * 0.07, colour: i % 3 ? '251, 191, 36' : '103, 232, 249',
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 0.9;
      p.vy = p.vy * (1 - dt * 0.9) - dt * 0.12;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.y -= dt * 0.45;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }
}
