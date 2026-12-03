// Keyboard and mouse, read every frame. Steering comes from the arrow keys or A/D; the
// mouse steers too: hold the button and the car chases the pointer, which makes the game
// playable with one hand. Space is nitro, Enter/Space/click confirms on menus, P pauses,
// M mutes, R restarts from the finish screen.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let mouseIn = false;

  function keyName(event) {
    // Lowercase everything, so 'ArrowUp' and 'arrowup' are the same key.
    return event.key.toLowerCase();
  }

  function onKeyDown(event) {
    const key = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'escape') actions |= ACTION_PAUSE;
    if (key === 'r') actions |= ACTION_RESTART;
    if (key === 'm') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    keys.delete(keyName(event));
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    // The canvas fills the window; the logical field is letterboxed inside it.
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const ox = (rect.width - 1280 * scale) / 2;
    const oy = (rect.height - 720 * scale) / 2;
    mouseX = (event.clientX - rect.left - ox) / scale;
    mouseY = (event.clientY - rect.top - oy) / scale;
    mouseIn = mouseX >= 0 && mouseX <= 1280 && mouseY >= 0 && mouseY <= 720;
  }

  function onPointerDown(event) {
    pointer(event);
    mouseDown = true;
    actions |= ACTION_CONFIRM;
  }

  function onPointerUp() {
    mouseDown = false;
  }

  function onPointerMove(event) {
    pointer(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /**
   * The player's drive for this frame. `car` is needed for mouse steering, which aims the
   * car at the pointer. Returns {steer, throttle, brake, nitro}.
   */
  function drive(car) {
    let steer = 0;
    if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
    if (keys.has('arrowright') || keys.has('d')) steer += 1;
    let throttle = 0;
    if (keys.has('arrowup') || keys.has('w')) throttle = 1;
    let brake = 0;
    if (keys.has('arrowdown') || keys.has('s')) brake = 1;
    const nitro = keys.has(' ') || (mouseDown && mouseIn);
    if (mouseDown && mouseIn && car) {
      const dx = mouseX - car.x;
      const dy = mouseY - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 46) {
        const want = Math.atan2(dy, dx);
        let diff = want - car.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = Math.max(-1, Math.min(1, diff * 2.2));
        throttle = Math.abs(diff) < 1.9 ? 1 : 0.4;
      }
    }
    return { steer, throttle, brake, nitro };
  }

  return { takeActions, drive };
}
