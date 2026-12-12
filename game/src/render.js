// Drawing the night garden: slate walls with moss, a warm lantern pool of
// light in blue dark, explored corridors remembered as faint teal lines, and
// a moon-cyan exit that stays findable. Everything is canvas shapes — no
// images — so the game plays offline from its own files alone.

import { CELL, COLOURS, LIGHT_CELLS, LIGHT_CELLS_LOW, OIL_LOW } from './config.js';
import { DIRS, cellIndex } from './maze.js';
import { cellHash } from './rng.js';

/** Camera: centred on the player, clamped so the maze edge never shows void. */
export function makeCamera(world, width, height) {
  const px = Math.max(34, Math.min(width / 17, height / 11));
  const viewW = width / px;
  const viewH = height / px;
  const clampAxis = (focus, view, size) =>
    size <= view ? (size - view) / 2 : Math.min(size - view, Math.max(0, focus - view / 2));
  return {
    px,
    x: clampAxis(world.player.x, viewW, world.maze.cols),
    y: clampAxis(world.player.y, viewH, world.maze.rows),
    width,
    height,
  };
}

export function worldToScreen(camera, x, y) {
  return { x: (x - camera.x) * camera.px, y: (y - camera.y) * camera.px };
}

export function screenToWorld(camera, x, y) {
  return { x: x / camera.px + camera.x, y: y / camera.px + camera.y };
}

function visibleCells(world, camera) {
  const x0 = Math.max(0, Math.floor(camera.x) - 1);
  const y0 = Math.max(0, Math.floor(camera.y) - 1);
  const x1 = Math.min(world.maze.cols - 1, Math.ceil(camera.x + camera.width / camera.px) + 1);
  const y1 = Math.min(world.maze.rows - 1, Math.ceil(camera.y + camera.height / camera.px) + 1);
  return { x0, y0, x1, y1 };
}

/** Every wall segment of the maze as {ax, ay, bx, by, horizontal}, each once. */
export function wallSegments(maze) {
  const segments = [];
  for (const cell of maze.cells) {
    if (cell.walls[0]) segments.push({ ax: cell.x, ay: cell.y, bx: cell.x + 1, by: cell.y, horizontal: true });
    if (cell.walls[3]) segments.push({ ax: cell.x, ay: cell.y, bx: cell.x, by: cell.y + 1, horizontal: false });
    if (cell.x === maze.cols - 1 && cell.walls[1]) {
      segments.push({ ax: cell.x + 1, ay: cell.y, bx: cell.x + 1, by: cell.y + 1, horizontal: false });
    }
    if (cell.y === maze.rows - 1 && cell.walls[2]) {
      segments.push({ ax: cell.x, ay: cell.y + 1, bx: cell.x + 1, by: cell.y + 1, horizontal: true });
    }
  }
  return segments;
}

function drawFloor(ctx, world, camera, now) {
  const { x0, y0, x1, y1 } = visibleCells(world, camera);
  const px = camera.px;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const at = worldToScreen(camera, x, y);
      ctx.fillStyle = (x + y) % 2 === 0 ? COLOURS.floorA : COLOURS.floorB;
      ctx.fillRect(at.x, at.y, px + 1, px + 1);
      // Worn flagstone detail: a crack or a moss patch, fixed per cell.
      const h = cellHash(x, y, 7);
      if (h > 0.72) {
        ctx.strokeStyle = COLOURS.floorLine;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(at.x + px * (0.2 + h * 0.3), at.y + px * 0.25);
        ctx.lineTo(at.x + px * 0.5, at.y + px * 0.55);
        ctx.lineTo(at.x + px * (0.65 + h * 0.2), at.y + px * 0.8);
        ctx.stroke();
      } else if (h < 0.2) {
        ctx.fillStyle = 'rgba(44, 74, 58, 0.5)';
        ctx.beginPath();
        ctx.ellipse(at.x + px * (0.3 + h), at.y + px * 0.7, px * 0.16, px * 0.09, h * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Fireflies drifting over the whole garden, brightest near the lantern.
  for (let i = 0; i < 26; i += 1) {
    const fx = cellHash(i, 3, 11) * world.maze.cols + Math.sin(now * 0.4 + i * 1.7) * 0.4;
    const fy = cellHash(i, 9, 13) * world.maze.rows + Math.cos(now * 0.33 + i * 2.3) * 0.4;
    const at = worldToScreen(camera, fx, fy);
    if (at.x < -10 || at.y < -10 || at.x > camera.width + 10 || at.y > camera.height + 10) continue;
    const glow = 0.25 + 0.55 * Math.abs(Math.sin(now * 1.3 + i * 2.1));
    ctx.fillStyle = `rgba(190, 242, 180, ${glow.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChalkAndPath(ctx, world, camera, hoverCell) {
  const px = camera.px;
  ctx.strokeStyle = COLOURS.chalk;
  ctx.lineWidth = Math.max(2, px * 0.045);
  ctx.lineCap = 'round';
  for (const key of world.chalkMarks) {
    const [x, y] = key.split(',').map(Number);
    const at = worldToScreen(camera, x + 0.5, y + 0.5);
    const r = px * 0.2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(at.x - r, at.y - r);
    ctx.lineTo(at.x + r, at.y + r);
    ctx.moveTo(at.x + r, at.y - r);
    ctx.lineTo(at.x - r, at.y + r);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Click-to-walk route: amber dots the bearer is following.
  if (world.path.length > 0) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
    for (const step of world.path) {
      const at = worldToScreen(camera, step.x + 0.5, step.y + 0.5);
      ctx.beginPath();
      ctx.arc(at.x, at.y, Math.max(2.4, px * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (hoverCell) {
    const at = worldToScreen(camera, hoverCell.x, hoverCell.y);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(at.x + 3, at.y + 3, px - 6, px - 6);
  }
}

function drawKey(ctx, at, px, now, phase) {
  const bob = Math.sin(now * 2.6 + phase) * px * 0.05;
  const y = at.y + bob;
  ctx.save();
  ctx.translate(at.x, y);
  ctx.rotate(-0.6);
  ctx.strokeStyle = COLOURS.key;
  ctx.fillStyle = COLOURS.key;
  ctx.lineWidth = Math.max(2.4, px * 0.06);
  ctx.shadowColor = 'rgba(253, 224, 71, 0.8)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(-px * 0.14, 0, px * 0.13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-px * 0.03, 0);
  ctx.lineTo(px * 0.3, 0);
  ctx.stroke();
  ctx.fillRect(px * 0.18, 0, px * 0.055, px * 0.14);
  ctx.fillRect(px * 0.28, 0, px * 0.055, px * 0.18);
  ctx.restore();
}

function drawFlask(ctx, at, px, now, phase) {
  const bob = Math.sin(now * 2.2 + phase) * px * 0.04;
  ctx.save();
  ctx.translate(at.x, at.y + bob);
  ctx.shadowColor = 'rgba(251, 146, 60, 0.75)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.moveTo(-px * 0.07, -px * 0.24);
  ctx.lineTo(px * 0.07, -px * 0.24);
  ctx.lineTo(px * 0.16, px * 0.02);
  ctx.quadraticCurveTo(px * 0.2, px * 0.24, 0, px * 0.26);
  ctx.quadraticCurveTo(-px * 0.2, px * 0.24, -px * 0.16, px * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLOURS.flask;
  ctx.beginPath();
  ctx.ellipse(0, px * 0.1, px * 0.13, px * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fed7aa';
  ctx.fillRect(-px * 0.08, -px * 0.3, px * 0.16, px * 0.08);
  ctx.restore();
}

function drawGate(ctx, world, camera, gate, now) {
  const px = camera.px;
  const cx = gate.x + 0.5 + DIRS[gate.dir].dx * 0.5;
  const cy = gate.y + 0.5 + DIRS[gate.dir].dy * 0.5;
  const at = worldToScreen(camera, cx, cy);
  const horizontal = DIRS[gate.dir].dy !== 0;
  ctx.save();
  ctx.translate(at.x, at.y);
  if (!horizontal) ctx.rotate(Math.PI / 2);
  const w = px * 1.02;
  const h = px * 0.34;
  if (gate.open) {
    // Swung aside: bars folded against the wall, the way clear.
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = COLOURS.gateDark;
    ctx.fillRect(-w / 2, -h / 2, w * 0.16, h);
    ctx.fillRect(w / 2 - w * 0.16, -h / 2, w * 0.16, h);
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(4, 7, 14, 0.5)';
  ctx.fillRect(-w / 2 + 3, -h / 2 + 5, w, h);
  ctx.fillStyle = COLOURS.gateDark;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = COLOURS.gate;
  for (let i = 0; i < 7; i += 1) {
    const bx = -w / 2 + (i + 0.5) * (w / 7);
    ctx.fillRect(bx - px * 0.028, -h / 2, px * 0.056, h);
  }
  ctx.fillRect(-w / 2, -px * 0.035, w, px * 0.07);
  // The lock: gold, unmissable, with a keyhole.
  const pulse = 1 + Math.sin(now * 3) * 0.06;
  ctx.shadowColor = 'rgba(253, 224, 71, 0.65)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = COLOURS.amber;
  const lock = px * 0.2 * pulse;
  ctx.beginPath();
  ctx.roundRect(-lock / 2, -lock / 2, lock, lock * 1.1, lock * 0.25);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = COLOURS.amber;
  ctx.lineWidth = Math.max(2, px * 0.045);
  ctx.beginPath();
  ctx.arc(0, -lock * 0.5, lock * 0.34, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.arc(0, 0, lock * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-lock * 0.06, 0, lock * 0.12, lock * 0.3);
  ctx.restore();
}

function drawExit(ctx, world, camera, now) {
  const px = camera.px;
  const exit = world.maze.exit;
  const at = worldToScreen(camera, exit.x + 0.5, exit.y + 0.5);
  const pulse = 0.75 + Math.sin(now * 2.4) * 0.25;
  // Beacon of moonlight rising from the gate.
  const beam = ctx.createLinearGradient(at.x, at.y - px * 3.2, at.x, at.y);
  beam.addColorStop(0, 'rgba(103, 232, 249, 0)');
  beam.addColorStop(1, `rgba(103, 232, 249, ${(0.34 * pulse).toFixed(3)})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(at.x - px * 0.42, at.y);
  ctx.lineTo(at.x - px * 0.13, at.y - px * 3.2);
  ctx.lineTo(at.x + px * 0.13, at.y - px * 3.2);
  ctx.lineTo(at.x + px * 0.42, at.y);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(at.x, at.y, 2, at.x, at.y, px * 1.15);
  glow.addColorStop(0, `rgba(165, 243, 252, ${(0.75 * pulse).toFixed(3)})`);
  glow.addColorStop(1, 'rgba(103, 232, 249, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(at.x, at.y, px * 1.15, 0, Math.PI * 2);
  ctx.fill();
  // The arch itself: two pillars, a lintel, a moon disc between them.
  ctx.fillStyle = COLOURS.exitDeep;
  ctx.fillRect(at.x - px * 0.44, at.y - px * 0.46, px * 0.17, px * 0.92);
  ctx.fillRect(at.x + px * 0.27, at.y - px * 0.46, px * 0.17, px * 0.92);
  ctx.fillRect(at.x - px * 0.5, at.y - px * 0.62, px * 1.0, px * 0.18);
  ctx.fillStyle = COLOURS.exit;
  ctx.fillRect(at.x - px * 0.44, at.y - px * 0.46, px * 0.05, px * 0.92);
  ctx.fillRect(at.x + px * 0.27, at.y - px * 0.46, px * 0.05, px * 0.92);
  ctx.shadowColor = 'rgba(103, 232, 249, 0.9)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ecfeff';
  ctx.beginPath();
  ctx.arc(at.x, at.y - px * 0.05, px * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#cffafe';
  ctx.font = `700 ${Math.max(11, px * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', at.x, at.y + px * 0.78);
}

function drawWalls(ctx, world, camera, segments) {
  const px = camera.px;
  const thick = px * 0.26;
  ctx.lineCap = 'round';
  // Drop shadow, then the stone face, then a lit top edge.
  for (const pass of [0, 1, 2]) {
    for (const seg of segments) {
      const a = worldToScreen(camera, seg.ax, seg.ay);
      const b = worldToScreen(camera, seg.bx, seg.by);
      if (Math.max(a.x, b.x) < -px || Math.min(a.x, b.x) > camera.width + px) continue;
      if (Math.max(a.y, b.y) < -px || Math.min(a.y, b.y) > camera.height + px) continue;
      ctx.beginPath();
      if (pass === 0) {
        ctx.strokeStyle = COLOURS.wallShadow;
        ctx.lineWidth = thick;
        ctx.moveTo(a.x + px * 0.06, a.y + px * 0.1);
        ctx.lineTo(b.x + px * 0.06, b.y + px * 0.1);
      } else if (pass === 1) {
        ctx.strokeStyle = COLOURS.wallFace;
        ctx.lineWidth = thick;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      } else {
        ctx.strokeStyle = COLOURS.wallTop;
        ctx.lineWidth = thick * 0.62;
        ctx.moveTo(a.x, a.y - thick * 0.14);
        ctx.lineTo(b.x, b.y - thick * 0.14);
      }
      ctx.stroke();
    }
  }
  // Stone joints and moss along the tops, fixed per segment.
  ctx.lineWidth = Math.max(1.2, px * 0.03);
  for (const seg of segments) {
    const mid = worldToScreen(camera, (seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2);
    if (mid.x < -px || mid.y < -px || mid.x > camera.width + px || mid.y > camera.height + px) continue;
    const h = cellHash(seg.ax * 2 + (seg.horizontal ? 0 : 1), seg.ay * 2, 21);
    ctx.strokeStyle = 'rgba(10, 16, 28, 0.55)';
    ctx.beginPath();
    if (seg.horizontal) {
      ctx.moveTo(mid.x, mid.y - thick * 0.42);
      ctx.lineTo(mid.x, mid.y + thick * 0.3);
    } else {
      ctx.moveTo(mid.x - thick * 0.42, mid.y);
      ctx.lineTo(mid.x + thick * 0.3, mid.y);
    }
    ctx.stroke();
    if (h > 0.55) {
      ctx.fillStyle = 'rgba(74, 140, 96, 0.75)';
      ctx.beginPath();
      ctx.ellipse(mid.x + (h - 0.7) * px, mid.y - thick * 0.3, px * 0.11, px * 0.05, h * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Corner posts where walls meet.
  const posts = new Set();
  for (const seg of segments) {
    posts.add(`${seg.ax},${seg.ay}`);
    posts.add(`${seg.bx},${seg.by}`);
  }
  for (const key of posts) {
    const [x, y] = key.split(',').map(Number);
    const at = worldToScreen(camera, x, y);
    if (at.x < -px || at.y < -px || at.x > camera.width + px || at.y > camera.height + px) continue;
    ctx.fillStyle = COLOURS.wallFace;
    ctx.beginPath();
    ctx.arc(at.x, at.y, thick * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.wallEdge;
    ctx.beginPath();
    ctx.arc(at.x - thick * 0.12, at.y - thick * 0.18, thick * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, world, camera, now) {
  const px = camera.px;
  const p = world.player;
  const at = worldToScreen(camera, p.x, p.y);
  const bob = p.moving ? Math.abs(Math.sin(p.stride * 9)) * px * 0.05 : Math.sin(now * 2) * px * 0.015;
  const r = px * 0.3;
  ctx.fillStyle = 'rgba(2, 5, 12, 0.55)';
  ctx.beginPath();
  ctx.ellipse(at.x, at.y + r * 0.95, r * 0.95, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak: a hooded amber figure, hem swinging with the stride.
  const sway = p.moving ? Math.sin(p.stride * 9) * px * 0.045 : 0;
  const gradient = ctx.createLinearGradient(at.x, at.y - r * 1.5, at.x, at.y + r);
  gradient.addColorStop(0, COLOURS.amber);
  gradient.addColorStop(1, COLOURS.cloakDark);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(at.x, at.y - r * 1.55 - bob);
  ctx.quadraticCurveTo(at.x + r * 1.05, at.y - r * 0.7 - bob, at.x + r * 0.92 + sway, at.y + r * 0.95);
  ctx.quadraticCurveTo(at.x, at.y + r * 0.72, at.x - r * 0.92 + sway, at.y + r * 0.95);
  ctx.quadraticCurveTo(at.x - r * 1.05, at.y - r * 0.7 - bob, at.x, at.y - r * 1.55 - bob);
  ctx.fill();
  // Hood opening and face, turned toward travel.
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.ellipse(at.x + p.facing * r * 0.14, at.y - r * 1.02 - bob, r * 0.52, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLOURS.skin;
  ctx.beginPath();
  ctx.ellipse(at.x + p.facing * r * 0.2, at.y - r * 0.98 - bob, r * 0.36, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c0a00';
  ctx.beginPath();
  ctx.arc(at.x + p.facing * r * 0.34, at.y - r * 1.04 - bob, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out to one side, swinging as she walks.
  const swing = Math.sin(p.stride * 9 + 0.6) * (p.moving ? px * 0.07 : px * 0.015);
  const lx = at.x + p.facing * r * 1.18 + swing;
  const ly = at.y - r * 0.28 - bob + Math.abs(swing) * 0.4;
  ctx.strokeStyle = COLOURS.cloakDark;
  ctx.lineWidth = Math.max(2.4, px * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(at.x + p.facing * r * 0.55, at.y - r * 0.62 - bob);
  ctx.lineTo(lx, ly - px * 0.14);
  ctx.stroke();
  const flame = 0.8 + Math.sin(now * 11) * 0.12 + Math.sin(now * 23 + 1) * 0.08;
  ctx.shadowColor = 'rgba(251, 191, 36, 0.95)';
  ctx.shadowBlur = 22 * flame;
  ctx.fillStyle = '#451a03';
  ctx.fillRect(lx - px * 0.085, ly - px * 0.15, px * 0.17, px * 0.05);
  ctx.fillStyle = `rgba(254, 243, 199, ${flame.toFixed(3)})`;
  ctx.beginPath();
  ctx.roundRect(lx - px * 0.075, ly - px * 0.1, px * 0.15, px * 0.2, px * 0.04);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = Math.max(1.6, px * 0.035);
  ctx.strokeRect(lx - px * 0.085, ly - px * 0.11, px * 0.17, px * 0.23);
}

/** Darkness with a lantern hole; the exit beacon and key glints pierce it. */
function drawDarkness(ctx, world, camera, now) {
  const px = camera.px;
  const at = worldToScreen(camera, world.player.x, world.player.y);
  const oilShare = Math.max(0, Math.min(1, world.oil / 100));
  const sputter = world.oil < OIL_LOW ? Math.sin(now * 17) * 0.12 + Math.sin(now * 29) * 0.07 : 0;
  const radiusCells = LIGHT_CELLS_LOW + (LIGHT_CELLS - LIGHT_CELLS_LOW) * Math.sqrt(oilShare);
  const radius = radiusCells * px * (1 + Math.sin(now * 7.3) * 0.018 + sputter);
  const dark = ctx.createRadialGradient(at.x, at.y, radius * 0.24, at.x, at.y, radius * 1.65);
  dark.addColorStop(0, 'rgba(5, 8, 18, 0)');
  dark.addColorStop(0.52, 'rgba(5, 8, 18, 0.10)');
  dark.addColorStop(0.82, 'rgba(5, 8, 18, 0.52)');
  dark.addColorStop(1, 'rgba(4, 6, 15, 0.80)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, camera.width, camera.height);
  // Warm pool inside the light.
  const warm = ctx.createRadialGradient(at.x, at.y, 4, at.x, at.y, radius);
  warm.addColorStop(0, 'rgba(251, 191, 36, 0.20)');
  warm.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(at.x - radius, at.y - radius, radius * 2, radius * 2);
  // The exit beacon stays faintly visible through the dark: always findable.
  const exitAt = worldToScreen(camera, world.maze.exit.x + 0.5, world.maze.exit.y + 0.5);
  const beacon = ctx.createRadialGradient(exitAt.x, exitAt.y, 2, exitAt.x, exitAt.y, px * 1.5);
  beacon.addColorStop(0, 'rgba(103, 232, 249, 0.5)');
  beacon.addColorStop(1, 'rgba(103, 232, 249, 0)');
  ctx.fillStyle = beacon;
  ctx.beginPath();
  ctx.arc(exitAt.x, exitAt.y, px * 1.5, 0, Math.PI * 2);
  ctx.fill();
}

/** Explored corridors remembered above the darkness, as a cartographer's lines. */
function drawMemory(ctx, world, camera, segments) {
  const px = camera.px;
  ctx.lineCap = 'round';
  for (const seg of segments) {
    const nearA = world.explored.has(`${seg.ax},${seg.ay}`) || world.explored.has(`${seg.ax - 1},${seg.ay}`) ||
      world.explored.has(`${seg.ax},${seg.ay - 1}`) || world.explored.has(`${seg.ax - 1},${seg.ay - 1}`);
    if (!nearA) continue;
    const a = worldToScreen(camera, seg.ax, seg.ay);
    const b = worldToScreen(camera, seg.bx, seg.by);
    if (Math.max(a.x, b.x) < -px || Math.min(a.x, b.x) > camera.width + px) continue;
    if (Math.max(a.y, b.y) < -px || Math.min(a.y, b.y) > camera.height + px) continue;
    ctx.strokeStyle = COLOURS.memoryLine;
    ctx.lineWidth = Math.max(1.6, px * 0.05);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawParticlesAndFloaters(ctx, world, camera) {
  const px = camera.px;
  for (const p of world.particles) {
    const at = worldToScreen(camera, p.x, p.y);
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = `rgba(${p.colour}, ${(alpha * 0.9).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, Math.max(1.6, p.size * px), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.max(13, px * 0.3)}px system-ui, sans-serif`;
  for (const f of world.floaters) {
    const at = worldToScreen(camera, f.x, f.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.colour;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.fillText(f.text, at.x, at.y);
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

/** The whole maze scene, before HUD panels and screens are laid over it. */
export function drawScene(ctx, world, camera, now, hoverCell) {
  ctx.fillStyle = COLOURS.night;
  ctx.fillRect(0, 0, camera.width, camera.height);
  const segments = wallSegments(world.maze);
  drawFloor(ctx, world, camera, now);
  drawChalkAndPath(ctx, world, camera, hoverCell);
  drawExit(ctx, world, camera, now);
  world.maze.keys.forEach((key, i) => {
    if (!key.taken) drawKey(ctx, worldToScreen(camera, key.x + 0.5, key.y + 0.5), camera.px, now, i * 1.9);
  });
  world.maze.flasks.forEach((flask, i) => {
    if (!flask.taken) drawFlask(ctx, worldToScreen(camera, flask.x + 0.5, flask.y + 0.5), camera.px, now, i * 2.4);
  });
  drawWalls(ctx, world, camera, segments);
  for (const gate of world.maze.gates) drawGate(ctx, world, camera, gate, now);
  drawPlayer(ctx, world, camera, now);
  drawDarkness(ctx, world, camera, now);
  drawMemory(ctx, world, camera, segments);
  drawParticlesAndFloaters(ctx, world, camera);
}

export { CELL };
