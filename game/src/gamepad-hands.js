// The gamepad as a pair of hands: sticks and buttons turned into steering, held controls and one-off presses.
// readPad() is plain logic on a snapshot of the pad, so tests can run it; createGamepadHands() reads the real one.

export const STICK_DEADZONE = 0.18; // a worn stick never rests at exactly zero
const STICK_CURVE = 1.3; // gentle: small nudges stay small, the rim is still full lock
const TRIGGER_AT = 0.15;
const PULL_BACK_AT = 0.6; // stick pulled down this far: a throw goes behind the cart
const MENU_STICK_AT = 0.6;
const MENU_REPEAT_MS = 220; // a held direction walks the menu at this pace

// Standard mapping: button name -> index
const BUTTONS = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, Start: 9, Up: 12, Down: 13, Left: 14, Right: 15 };
const TRIGGERS = new Set(['LT', 'RT']);
const MENU_CODE_OF = { Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight' };

export const quietPad = () => ({ down: new Set(), menuCode: null, menuAt: 0 });

// -1..1 from a raw stick axis: nothing inside the dead zone, then rescaled so the stick starts from 0 at its edge
export function stickSteer(x) {
  const size = Math.abs(x ?? 0);
  if (size <= STICK_DEADZONE) return 0;
  const rescaled = Math.min(1, (size - STICK_DEADZONE) / (1 - STICK_DEADZONE));
  return Math.sign(x) * rescaled ** STICK_CURVE;
}

function buttonsDown(pad) {
  const down = new Set();
  for (const [name, index] of Object.entries(BUTTONS)) {
    const button = pad.buttons?.[index];
    if (!button) continue;
    if (TRIGGERS.has(name) ? button.value > TRIGGER_AT || button.pressed : button.pressed) down.add(name);
  }
  return down;
}

function menuDirection(down, axes) {
  const [x = 0, y = 0] = axes;
  if (Math.max(Math.abs(x), Math.abs(y)) > MENU_STICK_AT) {
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'ArrowRight' : 'ArrowLeft') : (y > 0 ? 'ArrowDown' : 'ArrowUp');
  }
  const name = ['Up', 'Down', 'Left', 'Right'].find((direction) => down.has(direction));
  return name ? MENU_CODE_OF[name] : null;
}

// pad: { buttons: [{ pressed, value }], axes: [] }, before: what the last call answered in `state`.
// Answers what is held, which buttons were pressed just now (names), the steering and the next menu step.
export function readPad(pad, before, nowMs) {
  const down = buttonsDown(pad);
  const pressed = [...down].filter((name) => !before.down.has(name));
  const dpad = (down.has('Right') ? 1 : 0) - (down.has('Left') ? 1 : 0);
  const stick = stickSteer(pad.axes?.[0]);

  const direction = menuDirection(down, pad.axes ?? []);
  const isNewStep = direction !== null && (direction !== before.menuCode || nowMs >= before.menuAt);
  const state = {
    down,
    menuCode: direction,
    menuAt: isNewStep ? nowMs + MENU_REPEAT_MS : before.menuAt,
  };
  return {
    steer: stick !== 0 ? stick : dpad,
    held: { drive: down.has('A') || down.has('RT'), brake: down.has('LT'), drift: down.has('LB') || down.has('RB') },
    pullingBack: (pad.axes?.[1] ?? 0) > PULL_BACK_AT,
    pressed,
    menuCode: isNewStep ? direction : null,
    state,
  };
}

// A page around the game can forbid gamepads (Permissions Policy): asking then throws, and there is simply no pad.
function connectedPads() {
  try {
    return [...(navigator.getGamepads?.() ?? [])];
  } catch {
    return [];
  }
}

// Reads the first connected standard pad once per frame. Answers null when there is none, or { lost: true } on
// the frame the pad in use went away.
export function createGamepadHands() {
  let state = quietPad();
  let pad = null;

  function poll(nowMs) {
    const found = connectedPads().find((candidate) => candidate?.connected && candidate.mapping === 'standard');
    const wasHeld = pad !== null;
    pad = found ?? null;
    if (!pad) {
      state = quietPad();
      return wasHeld ? { lost: true } : null;
    }
    const hands = readPad(pad, state, nowMs);
    ({ state } = hands);
    return hands;
  }

  // Not every pad can; a refused buzz is nobody's problem
  function rumble(strong, weak, durationMs) {
    try {
      const played = pad?.vibrationActuator?.playEffect('dual-rumble', { duration: durationMs, strongMagnitude: strong, weakMagnitude: weak });
      played?.catch?.(() => {});
    } catch {
      // no actuator, no buzz
    }
  }

  return { poll, rumble };
}
