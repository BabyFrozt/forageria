// Mobile touch controls: a left virtual joystick for movement, a right action
// button for gather/attack, drag-anywhere-else to orbit the camera, pinch to zoom.
export function initTouch(input, game) {
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  const layer = document.getElementById('touch-layer');
  if (!layer) return;
  if (!isTouch) { layer.style.display = 'none'; return; }
  document.body.classList.add('is-touch');

  const stick = document.getElementById('joystick');
  const knob = document.getElementById('joystick-knob');
  const actionBtn = document.getElementById('touch-action');

  // --- joystick ---
  let stickId = null, cx = 0, cy = 0;
  const R = 56;
  const startStick = (t) => {
    stickId = t.identifier;
    const r = stick.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    moveStick(t);
  };
  const moveStick = (t) => {
    let dx = t.clientX - cx, dy = t.clientY - cy;
    const d = Math.hypot(dx, dy) || 1;
    const cl = Math.min(d, R);
    const nx = (dx / d) * cl, ny = (dy / d) * cl;
    knob.style.transform = `translate(${nx}px, ${ny}px)`;
    input.touch.x = (dx / d) * Math.min(1, d / R);
    input.touch.y = (dy / d) * Math.min(1, d / R);
    input.touch.active = true;
  };
  const endStick = () => {
    stickId = null; knob.style.transform = 'translate(0,0)';
    input.touch.active = false; input.touch.x = input.touch.y = 0;
  };

  // --- camera orbit / pinch (touches not on the joystick or action button) ---
  let camId = null, lastX = 0, lastY = 0;
  let pinch = null;

  const onStart = (e) => {
    for (const t of e.changedTouches) {
      const el = document.elementFromPoint(t.clientX, t.clientY);
      if (el === actionBtn) { input.queueTouchAction(); continue; }
      if (el === stick || el === knob || stick.contains(el)) { if (stickId === null) startStick(t); continue; }
      if (camId === null) { camId = t.identifier; lastX = t.clientX; lastY = t.clientY; }
    }
    if (e.touches.length === 2) {
      pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    }
  };
  const onMove = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) moveStick(t);
      else if (t.identifier === camId) {
        game.orbit((t.clientX - lastX) * 0.005, (t.clientY - lastY) * 0.005);
        lastX = t.clientX; lastY = t.clientY;
      }
    }
    if (pinch != null && e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      game.zoom((pinch - d) * 0.04); pinch = d;
    }
    e.preventDefault();
  };
  const onEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) endStick();
      if (t.identifier === camId) camId = null;
    }
    if (e.touches.length < 2) pinch = null;
  };

  layer.addEventListener('touchstart', onStart, { passive: false });
  layer.addEventListener('touchmove', onMove, { passive: false });
  layer.addEventListener('touchend', onEnd);
  layer.addEventListener('touchcancel', onEnd);
}
