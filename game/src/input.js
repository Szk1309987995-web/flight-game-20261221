// Keyboard and mouse input. Pitch on Up/Down (or W/S), turning on Left/Right
// (or A/D), throttle on Shift/Ctrl and the mouse wheel; holding the mouse button
// steers pitch toward the pointer. P pauses, R restarts, Enter confirms, M mutes.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseDown = false;
  let mouseY = null;
  let wheelDelta = 0;

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(codeOf(event));
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => keys.delete(codeOf(event)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (event) => {
    mouseDown = true;
    mouseY = event.clientY;
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
    mouseY = null;
  });
  window.addEventListener('mousemove', (event) => {
    if (mouseDown) mouseY = event.clientY;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheelDelta += event.deltaY;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function held(...codes) {
    return codes.some((code) => keys.has(code));
  }

  return {
    /** -1 pitch down, +1 pitch up, from keys or the held mouse pointer. */
    pitch(canvasHeight) {
      if (mouseDown && mouseY !== null) {
        const target = (mouseY / Math.max(1, canvasHeight) - 0.5) * 2;
        return Math.max(-1, Math.min(1, -target * 1.4));
      }
      return (held('ArrowUp', 'KeyW') ? 1 : 0) - (held('ArrowDown', 'KeyS') ? 1 : 0);
    },
    /** -1 turn west, +1 turn east. */
    turn() {
      return (held('ArrowRight', 'KeyD') ? 1 : 0) - (held('ArrowLeft', 'KeyA') ? 1 : 0);
    },
    /** -1 throttle down, +1 throttle up. */
    throttle() {
      let value = (held('ShiftLeft', 'ShiftRight') ? 1 : 0) - (held('ControlLeft', 'ControlRight') ? 1 : 0);
      if (wheelDelta !== 0) {
        value += wheelDelta > 0 ? -0.12 : 0.12;
        wheelDelta = 0;
      }
      return value;
    },
    flapsPressed() {
      return keys.has('KeyF');
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
