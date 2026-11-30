// Keyboard and pointer input. Held keys steer; one-shot presses (start, pause, craft, eat)
// are queued as flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. The mouse aims: the loop turns its screen position into a
// world position with the camera, so clicks chop, mine and swing toward the cursor.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CRAFT_KEYS = { Digit1: 'campfire', Digit2: 'torch', Digit3: 'spear', Digit4: 'bandage' };

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let attackHeld = false;
  let craftQueued = null;
  let eatQueued = false;
  const mouse = { x: 0, y: 0, inside: false };

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      attackHeld = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (CRAFT_KEYS[event.code] && !event.repeat) {
      craftQueued = CRAFT_KEYS[event.code];
    } else if (event.code === 'KeyE' && !event.repeat) {
      eatQueued = true;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (CONFIRM.has(event.code)) attackHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
    attackHeld = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouse.inside = true;
    attackHeld = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    attackHeld = false;
  });

  return {
    /** Steering: -1/0/1 on each axis (WASD or arrows). */
    move() {
      return {
        mx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        my: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    /** Mouse position in client pixels; the loop maps it into the world. */
    mouse() {
      return mouse;
    },
    /** Held attack: Space or mouse button, for as long as it is down. */
    attackHeld() {
      return attackHeld;
    },
    /** The recipe key pressed since the last call, or null. */
    takeCraft() {
      const taken = craftQueued;
      craftQueued = null;
      return taken;
    },
    /** True once when E was pressed since the last call. */
    takeEat() {
      const taken = eatQueued;
      eatQueued = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
