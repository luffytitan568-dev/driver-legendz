// Keyboard + gamepad input, normalized.
const keys = new Set();
const pressed = new Set(); // edge-triggered this frame
const prevPad = {};

addEventListener('keydown', (e) => {
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; // typing in a form field is not driving
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const touch = { left: false, right: false, brake: false, nitro: false };
const touchPressed = new Set();

export const input = {
  steer: 0, throttle: 0, brake: 0,
  // on-screen buttons call this
  setTouch(key, on) {
    if (on && !touch[key]) touchPressed.add(key);
    touch[key] = on;
  },
  nitroPressed: false, cameraPressed: false, pausePressed: false, brakePressed: false,
  poll(autoAccel) {
    const k = (c) => keys.has(c);
    let steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    let throttle = k('KeyW') || k('ArrowUp') ? 1 : 0;
    let brake = k('KeyS') || k('ArrowDown') ? 1 : 0;
    let nitro = pressed.has('Space');
    let nitroHeld = k('Space');
    let cam = pressed.has('KeyC');
    let pause = pressed.has('Escape') || pressed.has('KeyP');
    let brakeP = pressed.has('KeyS') || pressed.has('ArrowDown');
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.15) steer = ax;
      const b = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
      const edge = (i) => { const now = b(i) > 0.5, was = prevPad[p.index + ':' + i]; prevPad[p.index + ':' + i] = now; return now && !was; };
      throttle = Math.max(throttle, b(7));
      brake = Math.max(brake, b(6));
      if (b(14) > 0.5) steer = -1;
      if (b(15) > 0.5) steer = 1;
      nitro = nitro || edge(0) || edge(5);
      nitroHeld = nitroHeld || b(0) > 0.5 || b(5) > 0.5;
      cam = cam || edge(3);
      pause = pause || edge(9);
      brakeP = brakeP || edge(6);
    }
    // touch buttons
    if (touch.left || touch.right) steer = (touch.right ? 1 : 0) - (touch.left ? 1 : 0);
    if (touch.brake) brake = 1;
    brakeP = brakeP || touchPressed.has('brake');
    nitro = nitro || touchPressed.has('nitro');
    nitroHeld = nitroHeld || touch.nitro;
    touchPressed.clear();
    if (autoAccel && brake < 0.1) throttle = Math.max(throttle, 1);
    this.steer = steer;
    this.throttle = throttle;
    this.brake = brake;
    this.nitroPressed = nitro;
    this.nitroHeld = nitroHeld;
    this.cameraPressed = cam;
    this.pausePressed = pause;
    this.brakePressed = brakeP;
    pressed.clear();
  },
  flush() { pressed.clear(); },
};
