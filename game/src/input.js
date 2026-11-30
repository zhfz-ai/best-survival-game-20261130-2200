// EMBERFALL — keyboard and mouse state. The game reads this, never the DOM
// events directly, so the autopilot in shots.js can drive the same input.
import { VIEW } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    /** Keys pressed since the last poll: edge-triggered actions read these. */
    this.pressed = new Set();
    this.mouseX = VIEW.width / 2;
    this.mouseY = VIEW.height / 2;
    this.mouseDown = false;
    this.mouseClicked = false;
    this.enabled = true;

    window.addEventListener('keydown', (event) => {
      if (!this.enabled) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = ((event.clientX - rect.left) / rect.width) * VIEW.width;
      this.mouseY = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mouseDown = true;
        this.mouseClicked = true;
      }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  down(key) {
    return this.keys.has(key.toLowerCase());
  }

  /** True once, on the frame the key went down. */
  wasPressed(key) {
    return this.pressed.has(key.toLowerCase());
  }

  /** Movement vector from WASD or arrows, normalized. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('a') || this.down('arrowleft')) x -= 1;
    if (this.down('d') || this.down('arrowright')) x += 1;
    if (this.down('w') || this.down('arrowup')) y -= 1;
    if (this.down('s') || this.down('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return [x, y];
  }

  /** Clear the edge-triggered sets; the loop calls this each frame. */
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
  }
}
