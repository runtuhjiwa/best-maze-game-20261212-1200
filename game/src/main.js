// Gloam Lantern — entry point. Owns the canvas, the screen state machine and
// the frame loop; the rules live in world.js, the drawing in render.js and
// hud.js, the sound in audio.js, the keys and mouse in input.js.

import { GameAudio } from './audio.js';
import {
  SCREEN_CLEARED, SCREEN_DARK, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE,
  drawHud, layoutButtons,
} from './hud.js';
import { Input, buttonAt } from './input.js';
import { drawScene, makeCamera, screenToWorld } from './render.js';
import { stageShot } from './shots.js';
import { World } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const shot = params.get('shot');

const world = new World();
const audio = new GameAudio();
let screen = SCREEN_TITLE;
let width = 1280;
let height = 800;
let hoverId = null;

if (shot) {
  screen = stageShot(shot, world, seed);
} else {
  world.startLevel(1, seed);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function announce() {
  status.textContent =
    `Depth ${world.level}. Time ${Math.floor(world.time)} seconds, ${world.steps} steps, ` +
    `oil ${Math.ceil(world.oil)}, map ${world.exploredPercent}% explored.`;
}

function startRun() {
  world.totalScore = 0;
  world.startLevel(1, seed);
  screen = SCREEN_PLAY;
  world.say('Follow the cyan beacon. Mind the oil.');
  announce();
}

function act(id) {
  audio.unlock();
  audio.play('click');
  if (id === 'start') startRun();
  if (id === 'resume') screen = SCREEN_PLAY;
  if (id === 'pause') screen = screen === SCREEN_PAUSE ? SCREEN_PLAY : SCREEN_PAUSE;
  if (id === 'restart' || id === 'retry') {
    world.startLevel(world.level, seed);
    screen = SCREEN_PLAY;
  }
  if (id === 'next') {
    world.startLevel(world.level + 1, seed);
    screen = SCREEN_PLAY;
    world.say(`Depth ${world.level}. Bigger maze, thinner oil.`);
  }
  if (id === 'mute') audio.toggleMute();
  announce();
}

const input = new Input(canvas, {
  onGesture: () => audio.unlock(),
  onChalk: () => {
    if (screen !== SCREEN_PLAY) return;
    const event = world.markChalk();
    if (event) audio.play(event);
  },
  onMute: () => act('mute'),
  onPause: () => {
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSE) act('pause');
  },
  onRestart: () => {
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSE || screen === SCREEN_DARK) act('restart');
  },
  onConfirm: () => {
    if (screen === SCREEN_TITLE) act('start');
    else if (screen === SCREEN_CLEARED) act('next');
    else if (screen === SCREEN_DARK) act('retry');
    else if (screen === SCREEN_PAUSE) act('resume');
  },
  onPointer: (x, y, button) => {
    audio.unlock();
    const hit = buttonAt(layoutButtons(width, height, screen), x, y);
    if (hit) {
      act(hit.id);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const camera = makeCamera(world, width, height);
    const at = screenToWorld(camera, x, y);
    const cell = { x: Math.floor(at.x), y: Math.floor(at.y) };
    if (button === 2) {
      if (cell.x === world.cell.x && cell.y === world.cell.y) {
        const event = world.markChalk();
        if (event) audio.play(event);
      }
      return;
    }
    // Click-to-walk only over ground the map already knows: the maze must
    // still be explored on foot, but backtracking is one click.
    if (!world.explored.has(`${cell.x},${cell.y}`)) {
      world.say('Unexplored dark. Walk it first, then the map remembers.');
      return;
    }
    if (world.walkTo(cell)) audio.play('click');
  },
});
canvas.tabIndex = 0;
canvas.focus();

let last = performance.now();
let announcedAt = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const now = nowMs / 1000;

  if (screen === SCREEN_PLAY) {
    const events = world.update(dt, input.steering());
    for (const event of events) audio.play(event);
    if (world.finished) {
      screen = SCREEN_CLEARED;
      announce();
    } else if (world.dead) {
      screen = SCREEN_DARK;
      announce();
    }
    if (now - announcedAt > 5) {
      announcedAt = now;
      announce();
    }
  } else if (screen === SCREEN_CLEARED || screen === SCREEN_DARK) {
    world.update(dt, { x: 0, y: 0, sprint: false });
  }

  const camera = makeCamera(world, width, height);
  const hoverWorld = screenToWorld(camera, input.mouse.x, input.mouse.y);
  const hoverCell = screen === SCREEN_PLAY
    ? { x: Math.floor(hoverWorld.x), y: Math.floor(hoverWorld.y) }
    : null;
  const hoverButton = buttonAt(layoutButtons(width, height, screen), input.mouse.x, input.mouse.y);
  hoverId = hoverButton ? hoverButton.id : null;
  canvas.style.cursor = hoverButton ? 'pointer' : 'crosshair';

  drawScene(ctx, world, camera, now, hoverCell);
  drawHud(ctx, world, width, height, screen, now, hoverId, audio.muted);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce();
