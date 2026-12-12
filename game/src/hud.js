// Panels over the maze: the run counted and timed up top, oil and tools at
// the lower left, a map that fills as you explore at the lower right, and the
// title / pause / depth-cleared / darkness screens. Buttons are laid out here
// and handed back so mouse input clicks exactly what is drawn.

import { COLOURS, OIL_LOW, OIL_MAX, formatTime } from './config.js';
import { DIRS } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_CLEARED = 'cleared';
export const SCREEN_DARK = 'dark';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = COLOURS.panel;
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

/** Clickable rectangles for the current screen; ids are handled in main.js. */
export function layoutButtons(width, height, screen) {
  const buttons = [];
  if (screen === SCREEN_PLAY || screen === SCREEN_PAUSE) {
    buttons.push({ id: 'mute', x: width - 118, y: 14, w: 48, h: 40, text: '♪' });
    buttons.push({ id: 'pause', x: width - 60, y: 14, w: 48, h: 40, text: screen === SCREEN_PAUSE ? '▶' : '❚❚' });
  }
  if (screen === SCREEN_TITLE) {
    buttons.push({ id: 'start', x: width / 2 - 130, y: height / 2 + 148, w: 260, h: 56, text: 'LIGHT THE LANTERN' });
  }
  if (screen === SCREEN_PAUSE) {
    buttons.push({ id: 'resume', x: width / 2 - 120, y: height / 2 + 6, w: 240, h: 50, text: 'KEEP WALKING' });
    buttons.push({ id: 'restart', x: width / 2 - 120, y: height / 2 + 66, w: 240, h: 50, text: 'RESTART DEPTH' });
  }
  if (screen === SCREEN_CLEARED) {
    buttons.push({ id: 'next', x: width / 2 - 130, y: height / 2 + 128, w: 260, h: 56, text: 'DESCEND DEEPER' });
  }
  if (screen === SCREEN_DARK) {
    buttons.push({ id: 'retry', x: width / 2 - 130, y: height / 2 + 96, w: 260, h: 56, text: 'RELIGHT & RETRY' });
  }
  return buttons;
}

function drawButtons(ctx, buttons, hoverId, muted) {
  for (const button of buttons) {
    const hover = button.id === hoverId;
    ctx.fillStyle = hover ? 'rgba(251, 191, 36, 0.92)' : 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = COLOURS.amber;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(button.x, button.y, button.w, button.h, 12);
    ctx.fill();
    ctx.stroke();
    const text = button.id === 'mute' && muted ? '✕' : button.text;
    label(ctx, text, button.x + button.w / 2, button.y + button.h / 2 + (button.h > 44 ? 7 : 6),
      button.h > 44 ? 19 : 17, hover ? '#451a03' : COLOURS.amber, 'center', 800);
  }
}

function drawTopBar(ctx, world, width) {
  panel(ctx, 14, 14, 300, 58);
  label(ctx, 'GLOAM LANTERN', 30, 40, 21, COLOURS.amber, 'left', 900);
  label(ctx, `DEPTH ${world.level} · ${world.maze.cols}×${world.maze.rows} MAZE`, 30, 62, 13, COLOURS.inkDim);
  const stats = [
    ['TIME', formatTime(world.time)],
    ['STEPS', String(world.steps)],
    ['SCORE', String(world.totalScore)],
  ];
  const boxW = 118;
  const startX = width / 2 - (boxW * stats.length + 16) / 2;
  stats.forEach(([name, value], i) => {
    const x = startX + i * (boxW + 8);
    panel(ctx, x, 14, boxW, 58);
    label(ctx, name, x + boxW / 2, 36, 12, COLOURS.inkDim, 'center', 800);
    label(ctx, value, x + boxW / 2, 62, 24, COLOURS.ink, 'center', 900);
  });
}

function drawObjective(ctx, world, width) {
  const keysLeft = world.maze.keys.filter((key) => !key.taken).length;
  const gatesShut = world.maze.gates.filter((gate) => !gate.open).length;
  let text = 'Reach the moon gate — follow the cyan beacon';
  if (gatesShut > 0 && world.keysHeld === 0 && keysLeft > 0) {
    text = `Find ${keysLeft} brass key${keysLeft > 1 ? 's' : ''} in the dead ends — ${gatesShut} iron gate${gatesShut > 1 ? 's' : ''} shut`;
  } else if (gatesShut > 0 && world.keysHeld > 0) {
    text = 'Key in hand — open the iron gate on the true path';
  }
  ctx.font = '700 16px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 44;
  panel(ctx, width / 2 - w / 2, 84, w, 36, 18);
  label(ctx, text, width / 2, 108, 16, '#cffafe', 'center');
}

function drawOilAndTools(ctx, world, height, now) {
  const x = 14;
  const y = height - 118;
  panel(ctx, x, y, 316, 104);
  label(ctx, 'LANTERN OIL', x + 16, y + 26, 13, COLOURS.inkDim, 'left', 800);
  const low = world.oil < OIL_LOW;
  if (low && Math.sin(now * 6) > 0) label(ctx, 'FLAME DYING!', x + 300, y + 26, 13, COLOURS.danger, 'right', 900);
  // The oil bar: every wrong turn is paid from here.
  ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.beginPath();
  ctx.roundRect(x + 16, y + 36, 284, 18, 9);
  ctx.fill();
  const share = Math.max(0, Math.min(1, world.oil / OIL_MAX));
  const gradient = ctx.createLinearGradient(x + 16, 0, x + 300, 0);
  gradient.addColorStop(0, low ? COLOURS.danger : COLOURS.amberDeep);
  gradient.addColorStop(1, low ? '#fca5a5' : COLOURS.amber);
  ctx.fillStyle = gradient;
  if (share > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x + 16, y + 36, 284 * share, 18, 9);
    ctx.fill();
  }
  label(ctx, `${Math.ceil(world.oil)}`, x + 16, y + 82, 22, low ? COLOURS.danger : COLOURS.amber, 'left', 900);
  // Keys held, chalk left, and a compass needle that always knows the exit.
  for (let i = 0; i < Math.max(1, world.maze.gates.length); i += 1) {
    const kx = x + 78 + i * 34;
    ctx.globalAlpha = i < world.keysHeld ? 1 : 0.28;
    ctx.strokeStyle = COLOURS.key;
    ctx.fillStyle = COLOURS.key;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(kx, y + 74, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(kx + 6, y + 72.5, 14, 3);
    ctx.fillRect(kx + 15, y + 72.5, 3, 7);
    ctx.globalAlpha = 1;
  }
  label(ctx, `✕ chalk ×${world.chalk}`, x + 170, y + 82, 14, COLOURS.ink);
  const cx = x + 282;
  const cy = y + 74;
  const angle = Math.atan2(
    world.maze.exit.y + 0.5 - world.player.y,
    world.maze.exit.x + 0.5 - world.player.x,
  );
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOURS.exit;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-7, -5);
  ctx.lineTo(-7, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The map panel: blank dark until you walk it, then corridors stay drawn. */
function drawMinimap(ctx, world, width, height, now) {
  const maze = world.maze;
  const panelW = 272;
  const panelH = 216;
  const x = width - panelW - 14;
  const y = height - panelH - 14;
  panel(ctx, x, y, panelW, panelH);
  label(ctx, 'MAP — FILLS AS YOU EXPLORE', x + 16, y + 26, 13, COLOURS.inkDim, 'left', 800);
  label(ctx, `${world.exploredPercent}%`, x + panelW - 16, y + 26, 16, COLOURS.exit, 'right', 900);
  const mapX = x + 14;
  const mapY = y + 38;
  const mapW = panelW - 28;
  const mapH = panelH - 54;
  const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
  const ox = mapX + (mapW - cell * maze.cols) / 2;
  const oy = mapY + (mapH - cell * maze.rows) / 2;
  ctx.fillStyle = 'rgba(2, 6, 14, 0.85)';
  ctx.fillRect(ox, oy, cell * maze.cols, cell * maze.rows);
  for (const key of world.explored) {
    const [cx, cy] = key.split(',').map(Number);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.20)';
    ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
  }
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = 'round';
  for (const cellData of maze.cells) {
    if (!world.explored.has(`${cellData.x},${cellData.y}`)) continue;
    for (let d = 0; d < 4; d += 1) {
      if (!cellData.walls[d]) continue;
      const ex = ox + cellData.x * cell;
      const ey = oy + cellData.y * cell;
      ctx.beginPath();
      if (d === 0) { ctx.moveTo(ex, ey); ctx.lineTo(ex + cell, ey); }
      if (d === 2) { ctx.moveTo(ex, ey + cell); ctx.lineTo(ex + cell, ey + cell); }
      if (d === 3) { ctx.moveTo(ex, ey); ctx.lineTo(ex, ey + cell); }
      if (d === 1) { ctx.moveTo(ex + cell, ey); ctx.lineTo(ex + cell, ey + cell); }
      ctx.stroke();
    }
  }
  for (const gate of maze.gates) {
    if (!world.explored.has(`${gate.x},${gate.y}`)) continue;
    const gx = ox + (gate.x + 0.5 + DIRS[gate.dir].dx * 0.5) * cell;
    const gy = oy + (gate.y + 0.5 + DIRS[gate.dir].dy * 0.5) * cell;
    ctx.fillStyle = gate.open ? COLOURS.good : COLOURS.danger;
    ctx.fillRect(gx - cell * 0.22, gy - cell * 0.22, cell * 0.44, cell * 0.44);
  }
  for (const key of maze.keys) {
    if (key.taken || !world.explored.has(`${key.x},${key.y}`)) continue;
    ctx.fillStyle = COLOURS.key;
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(2.6, cell * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }
  if (world.explored.has(`${maze.exit.x},${maze.exit.y}`)) {
    const ex = ox + (maze.exit.x + 0.5) * cell;
    const ey = oy + (maze.exit.y + 0.5) * cell;
    ctx.fillStyle = COLOURS.exit;
    ctx.shadowColor = COLOURS.exit;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(3.4, cell * 0.34), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.strokeStyle = COLOURS.chalk;
  ctx.lineWidth = 1.6;
  for (const mark of world.chalkMarks) {
    const [mx, my] = mark.split(',').map(Number);
    const cx = ox + (mx + 0.5) * cell;
    const cy = oy + (my + 0.5) * cell;
    const r = Math.max(2.4, cell * 0.26);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  const px = ox + world.player.x * cell;
  const py = oy + world.player.y * cell;
  ctx.fillStyle = COLOURS.amber;
  ctx.shadowColor = COLOURS.amber;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.6, cell * 0.36) * (1 + Math.sin(now * 5) * 0.12), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawHintAndControls(ctx, world, width, height) {
  if (world.hint && world.time < world.hintUntil) {
    ctx.font = '700 17px system-ui, sans-serif';
    const w = ctx.measureText(world.hint).width + 48;
    panel(ctx, width / 2 - w / 2, height - 86, w, 40, 20);
    label(ctx, world.hint, width / 2, height - 60, 17, COLOURS.amber, 'center');
  }
  label(ctx, 'WASD / arrows walk · click a corridor to pathfind · Shift sprint (burns oil) · Space chalk · M mute',
    width / 2, height - 16, 13.5, 'rgba(203, 220, 240, 0.75)', 'center', 600);
}

function dim(ctx, width, height, alpha = 0.62) {
  ctx.fillStyle = `rgba(4, 7, 16, ${alpha})`;
  ctx.fillRect(0, 0, width, height);
}

function drawTitle(ctx, world, width, height) {
  dim(ctx, width, height, 0.55);
  const cx = width / 2;
  label(ctx, 'GLOAM LANTERN', cx, height / 2 - 168, 74, COLOURS.amber, 'center', 900);
  label(ctx, 'A maze that eats lantern oil. Every wrong turn is paid in light.', cx, height / 2 - 128, 20, '#cffafe', 'center', 600);
  const boxW = 780;
  const boxX = cx - boxW / 2;
  const boxY = height / 2 - 100;
  panel(ctx, boxX, boxY, boxW, 224, 18);
  const lines = [
    ['Walk', 'WASD / arrow keys, or click a corridor and she pathfinds there'],
    ['Map', 'fills in as you explore — chalk ✕ marks dead ends (Space)'],
    ['Keys & gates', 'brass keys hide in dead ends; iron gates lock the true path'],
    ['Oil', 'burns while you walk, faster sprinting — flasks refill it'],
    ['Exit', 'the moon gate glows cyan; the compass needle always knows it'],
  ];
  lines.forEach(([head, body], i) => {
    label(ctx, head, boxX + 30, boxY + 42 + i * 38, 17, COLOURS.amber, 'left', 800);
    label(ctx, body, boxX + 216, boxY + 42 + i * 38, 16.5, COLOURS.ink);
  });
  label(ctx, `Each depth: a bigger maze, more gates, thinner oil. Best depth reached: ${world.bestDepth || '—'}`,
    cx, height / 2 + 240, 15, COLOURS.inkDim, 'center', 600);
}

function drawCleared(ctx, world, width, height) {
  dim(ctx, width, height, 0.45);
  const cx = width / 2;
  label(ctx, `DEPTH ${world.level} CLEARED`, cx, height / 2 - 150, 52, COLOURS.exit, 'center', 900);
  const s = world.scoreBreakdown;
  const rows = [
    ['Moon gate reached', `+${s.exit}`],
    [`Time ${formatTime(world.time)} (par ${formatTime(s.parSeconds)})`, `+${s.timeBonus}`],
    [`Oil left ${Math.ceil(world.oil)}`, `+${s.oilBonus}`],
    [`Map filled ${world.exploredPercent}% · ${world.steps} steps`, `+${s.mapBonus}`],
  ];
  const boxW = 520;
  panel(ctx, cx - boxW / 2, height / 2 - 118, boxW, 196, 18);
  rows.forEach(([head, value], i) => {
    label(ctx, head, cx - boxW / 2 + 30, height / 2 - 74 + i * 38, 18, COLOURS.ink);
    label(ctx, value, cx + boxW / 2 - 30, height / 2 - 74 + i * 38, 18, COLOURS.amber, 'right', 800);
  });
  label(ctx, `RUN SCORE ${s.total} · TOTAL ${world.totalScore}`, cx, height / 2 + 100, 22, COLOURS.ink, 'center', 900);
}

function drawDark(ctx, world, width, height) {
  dim(ctx, width, height, 0.78);
  const cx = width / 2;
  label(ctx, 'THE LANTERN DIES', cx, height / 2 - 96, 56, COLOURS.danger, 'center', 900);
  label(ctx, `Depth ${world.level} · ${formatTime(world.time)} · ${world.steps} steps · map ${world.exploredPercent}% filled`,
    cx, height / 2 - 52, 20, COLOURS.ink, 'center', 600);
  label(ctx, 'The dark keeps what it catches. Sprint less, chalk the dead ends,', cx, height / 2 - 8, 18, COLOURS.inkDim, 'center', 600);
  label(ctx, 'and never walk past an oil flask.', cx, height / 2 + 22, 18, COLOURS.inkDim, 'center', 600);
}

function drawPause(ctx, width, height) {
  dim(ctx, width, height, 0.6);
  label(ctx, 'PAUSED', width / 2, height / 2 - 60, 54, COLOURS.amber, 'center', 900);
  label(ctx, 'The flame waits with you. Oil is not burning.', width / 2, height / 2 - 20, 18, COLOURS.ink, 'center', 600);
}

/** All panels and screens for the current state. */
export function drawHud(ctx, world, width, height, screen, now, hoverId, muted) {
  if (screen !== SCREEN_TITLE) {
    drawTopBar(ctx, world, width);
    drawObjective(ctx, world, width);
    drawOilAndTools(ctx, world, height, now);
    drawMinimap(ctx, world, width, height, now);
    if (screen === SCREEN_PLAY) drawHintAndControls(ctx, world, width, height);
  }
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, width, height);
  if (screen === SCREEN_PAUSE) drawPause(ctx, width, height);
  if (screen === SCREEN_CLEARED) drawCleared(ctx, world, width, height);
  if (screen === SCREEN_DARK) drawDark(ctx, world, width, height);
  drawButtons(ctx, layoutButtons(width, height, screen), hoverId, muted);
}
