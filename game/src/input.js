// Keyboard and mouse: arrows/WASD to drive, Enter/Space to confirm, P to pause,
// R to restart, M to mute. Clicks land on the title and results buttons.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  const clicks = [];

  function onKey(event, down) {
    const name = KEYS[event.code];
    if (!name) return;
    if (name === 'confirm' || name === 'pause' || name === 'restart' || name === 'mute') {
      if (down) {
        if (name === 'confirm') actions |= ACTION_CONFIRM;
        if (name === 'pause') actions |= ACTION_PAUSE;
        if (name === 'restart') actions |= ACTION_RESTART;
        if (name === 'mute') actions |= ACTION_MUTE;
      }
    } else {
      held[name] = down;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  const keyDown = (event) => onKey(event, true);
  const keyUp = (event) => onKey(event, false);
  const click = (event) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('click', click);

  return {
    get up() { return held.up; },
    get down() { return held.down; },
    get left() { return held.left; },
    get right() { return held.right; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    destroy() {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      canvas.removeEventListener('click', click);
    },
  };
}
