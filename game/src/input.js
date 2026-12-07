// Harbor Lights FC — keyboard and mouse. WASD or arrows to move, Shift to
// sprint, X or a left-click to pass toward the pointer, Space to shoot,
// Q to switch to the teammate nearest the ball, M to mute, R to play again.
//
// One-shot actions (pass, shoot, switch) are queued so a press between two
// frames is never lost; menu actions (confirm, restart, mute) go straight to
// the game through the onMenu callback.

export class Input {
  constructor(canvas, onMenu) {
    this.canvas = canvas;
    this.onMenu = onMenu;
    this.keys = new Set();
    this.queued = [];
    this.mouseX = 0;
    this.mouseY = 0;
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keyUp(e));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => this.mouseMove(e));
    canvas.addEventListener('mousedown', (e) => this.mouseDown(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  keyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const k = e.key.toLowerCase();
    if (k === 'x') this.queued.push('pass');
    if (k === ' ') this.queued.push('shoot');
    if (k === 'q' || e.key === 'Tab') {
      e.preventDefault();
      this.queued.push('switch');
    }
    if (k === 'enter') this.onMenu('confirm');
    if (k === 'r') this.onMenu('restart');
    if (k === 'm') this.onMenu('mute');
  }

  keyUp(e) {
    this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  }

  mouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    this.mouseY = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
  }

  mouseDown(e) {
    this.mouseMove(e);
    if (e.button === 0) this.queued.push('pass');
    if (e.button === 2) this.queued.push('shoot');
  }

  // Movement vector from the keys held, normalised by the caller.
  get moveX() {
    const left = this.keys.has('a') || this.keys.has('ArrowLeft');
    const right = this.keys.has('d') || this.keys.has('ArrowRight');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  get moveY() {
    const up = this.keys.has('w') || this.keys.has('ArrowUp');
    const down = this.keys.has('s') || this.keys.has('ArrowDown');
    return (down ? 1 : 0) - (up ? 1 : 0);
  }

  get sprint() {
    return this.keys.has('Shift');
  }

  // The frame's intents: movement now, one-shot presses consumed once.
  snapshot() {
    const snap = {
      moveX: this.moveX,
      moveY: this.moveY,
      sprint: this.sprint,
      aimX: this.mouseX,
      aimY: this.mouseY,
      passPressed: false,
      shootPressed: false,
      switchPressed: false,
    };
    for (const action of this.queued.splice(0)) {
      if (action === 'pass') snap.passPressed = true;
      if (action === 'shoot') snap.shootPressed = true;
      if (action === 'switch') snap.switchPressed = true;
    }
    return snap;
  }
}
