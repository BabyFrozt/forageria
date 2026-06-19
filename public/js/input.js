// Keyboard (physical key codes) + mouse. Physical codes so non-Latin layouts work.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();   // edge-triggered this frame
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.touch = { x: 0, y: 0, active: false }; // virtual joystick axis
    this._touchAction = false;
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) { this.mouse.down = true; this.mouse.clicked = true; } });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
  }
  down(code) { return this.keys.has(code); }
  justPressed(code) { return this.pressed.has(code); }
  axis() {
    if (this.touch.active) {
      const len = Math.min(1, Math.hypot(this.touch.x, this.touch.y));
      return { x: this.touch.x, y: this.touch.y, len };
    }
    let x = 0, y = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    const m = Math.hypot(x, y) || 1;
    return { x: x / m, y: y / m, len: Math.hypot(x, y) };
  }
  queueTouchAction() { this._touchAction = true; }
  consumeTouchAction() { const v = this._touchAction; this._touchAction = false; return v; }
  endFrame() { this.pressed.clear(); this.mouse.clicked = false; }
}
