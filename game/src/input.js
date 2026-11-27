// Keyboard and mouse, in one place. Keys are tracked as a live set; the game
// polls it each frame. Mouse: moving steers the turkey, clicking jumps, and
// buttons on the menus are real canvas hit-areas the game asks about.
import { KEYS } from './config.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered: consumed by the game each frame
    this.mouseX = null;
    this.mouseY = null;
    this.mouseMovedAt = 0;
    this.mouseDown = false;
    this.clicked = null; // {x, y} of the last click, consumed by the game
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouseMovedAt = performance.now();
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouseDown = true;
      this.mouseMovedAt = performance.now();
    });
    window.addEventListener('mouseup', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * canvas.width;
      const y = ((e.clientY - r.top) / r.height) * canvas.height;
      if (this.mouseDown) this.clicked = { x, y };
      this.mouseDown = false;
    });
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const t = e.touches[0];
      this.mouseX = ((t.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((t.clientY - r.top) / r.height) * canvas.height;
      this.clicked = { x: this.mouseX, y: this.mouseY };
      this.mouseMovedAt = performance.now();
    }, { passive: false });
  }

  down(group) {
    return KEYS[group].some((c) => this.keys.has(c));
  }

  wasPressed(group) {
    return KEYS[group].some((c) => this.pressed.has(c));
  }

  endFrame() {
    this.pressed.clear();
    this.clicked = null;
  }

  // The mouse steers only when it moved recently and no arrow key is held.
  steering(now) {
    if (this.mouseX === null) return null;
    if (now - this.mouseMovedAt > 400) return null;
    if (this.down('left') || this.down('right')) return null;
    return this.mouseX;
  }
}
