// Keyboard + mouse input: held direction (most recent key wins) and
// one-shot actions (confirm / pause / mute), consumed by takeActions().
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEY_DIRS = {
  KeyW: { dx: 0, dy: -1 },
  ArrowUp: { dx: 0, dy: -1 },
  KeyA: { dx: -1, dy: 0 },
  ArrowLeft: { dx: -1, dy: 0 },
  KeyS: { dx: 0, dy: 1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyD: { dx: 1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
};

export function createInput(canvas) {
  const held = [];
  let actions = 0;

  function press(code) {
    if (KEY_DIRS[code]) {
      const i = held.indexOf(code);
      if (i !== -1) held.splice(i, 1);
      held.push(code);
    } else if (code === 'Space' || code === 'Enter' || code === 'KeyE') {
      actions |= ACTION_CONFIRM;
    } else if (code === 'KeyP' || code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) press(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const i = held.indexOf(event.code);
    if (i !== -1) held.splice(i, 1);
  });
  // A click anywhere confirms, the same as Space — used to descend from
  // the title screen and to restart after the run ends.
  canvas.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  function direction() {
    if (held.length === 0) return { dx: 0, dy: 0 };
    return KEY_DIRS[held[held.length - 1]];
  }

  function takeActions() {
    const out = actions;
    actions = 0;
    return out;
  }

  return { direction, takeActions };
}
