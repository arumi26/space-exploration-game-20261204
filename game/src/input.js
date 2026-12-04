// Keyboard and mouse, read fresh every frame. The game never trusts a held key after the
// player lets go: every action is edge-triggered off a queue the loop drains.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_SCAN = 1 << 2;
export const ACTION_MUTE = 1 << 3;

/**
 * @param canvas the game canvas (mouse coordinates are mapped through its scale)
 * @param onNav called with world coordinates when the player clicks empty space
 */
export function createInput(canvas, onNav) {
  const keys = new Set();
  let queued = 0;
  let mouse = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'KeyE') queued |= ACTION_SCAN;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
      inside: true,
    };
  }

  function click(event) {
    pointer(event);
    queued |= ACTION_CONFIRM;
    if (onNav) onNav(mouse.x, mouse.y);
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', click);

  return {
    /** One-shot actions since the last read; reading clears them. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** Held steering this frame: -1 left, 0 none, +1 right; thrust held or not. */
    control() {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      const thrust = keys.has('ArrowUp') || keys.has('KeyW');
      const scan = keys.has('KeyE') || (queued & ACTION_SCAN) !== 0;
      return { turn: (right ? 1 : 0) - (left ? 1 : 0), thrust, scan };
    },
    /** The player's clicked nav point in world coordinates is kept by the caller. */
    mouse() { return mouse; },
    /** Let go of everything (the tab hid, the game paused). */
    releaseAll() { keys.clear(); },
  };
}
