// Keyboard and mouse, translated into intentions. Held keys steer, Shift
// sprints, Space chalks, a click on a corridor pathfinds there, a right-click
// chalks that cell's neighbour mark, and buttons are hit-tested against the
// rectangles hud.js drew.

const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export class Input {
  constructor(canvas, handlers) {
    this.handlers = handlers;
    this.held = new Set();
    this.mouse = { x: -1, y: -1 };
    canvas.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
    });
    canvas.addEventListener('mousedown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.handlers.onPointer(event.clientX - rect.left, event.clientY - rect.top, event.button);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  keyDown(event) {
    this.handlers.onGesture();
    if (KEY_DIRECTIONS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    this.held.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyC') this.handlers.onChalk();
    if (event.code === 'KeyM') this.handlers.onMute();
    if (event.code === 'KeyP' || event.code === 'Escape') this.handlers.onPause();
    if (event.code === 'KeyR') this.handlers.onRestart();
    if (event.code === 'Enter') this.handlers.onConfirm();
  }

  /** Current steering intention from the held keys. */
  steering() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const dir = KEY_DIRECTIONS[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    return { x, y, sprint: this.held.has('ShiftLeft') || this.held.has('ShiftRight') };
  }
}

/** The button under a point, if any. */
export function buttonAt(buttons, x, y) {
  return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
}
