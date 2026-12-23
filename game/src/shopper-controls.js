// The shopper's hands: which keys are down, which taps are waiting, and the eased steering wheel.
// Keyboard, mouse and the touch pads all write here; the race reads one input per simulation tick.

import { controlOfKey } from './key-bindings.js';
import { turnWheel } from './steering-feel.js';
import { SIM } from './tuning.js';

// What a press does once, whatever is held: control -> the taps it leaves for the next tick
const TAPS_OF = { drive: 'pushTap', drift: 'hopTap', throw: 'useItem', boost: 'boostTap', swap: 'swapTap' };
const WHEEL_REST_MS = 180; // a flick of the mouse wheel or a trackpad sends dozens of events: one swap
const THROW_BACK_SEC = 0.4;

const noTaps = () => ({ pushTap: false, hopTap: false, useItem: false, boostTap: false, swapTap: false });

// getSettings() answers { keys, steering, autoPush }, see player-settings.js
export function createShopperControls(getSettings) {
  const keysDown = new Set();
  const padsHeld = new Set(); // the touch pads on the glass
  let buttonsHeld = {}; // the gamepad, told anew every frame: { drive, brake, drift }
  let taps = noTaps();
  let wheel = 0;
  let analogSteer = 0; // a stick out of its dead zone, -1..1; 0 leaves the steering to the keys
  let wheelMovedAt = -Infinity;
  let throwBackSec = 0;

  const isHeld = (control, keys) => padsHeld.has(control) || buttonsHeld[control] || keys[control].some((code) => keysDown.has(code));

  function read() {
    const { keys, steering, autoPush } = getSettings();
    const wanted = analogSteer || (isHeld('right', keys) ? 1 : 0) - (isHeld('left', keys) ? 1 : 0);
    wheel = turnWheel(wheel, wanted, steering, SIM.fixedDt);
    const input = {
      throttle: isHeld('drive', keys) ? 1 : 0,
      brake: isHeld('brake', keys) ? 1 : 0,
      steer: wheel,
      drift: isHeld('drift', keys),
      aimBack: isAimingBack(),
      autoPush: Boolean(autoPush),
      ...taps,
    };
    throwBackSec = Math.max(0, throwBackSec - SIM.fixedDt);
    clearTaps();
    return input;
  }

  function isAimingBack() {
    return throwBackSec > 0 || isHeld('brake', getSettings().keys);
  }

  function tap(control) {
    if (TAPS_OF[control]) taps[TAPS_OF[control]] = true;
  }

  function clearTaps() {
    taps = noTaps();
  }

  function letGo() {
    keysDown.clear();
    padsHeld.clear();
    buttonsHeld = {};
    analogSteer = 0;
    wheel = 0;
    throwBackSec = 0;
    clearTaps();
  }

  return {
    read,
    tap,
    letGo,
    clearTaps,
    isAimingBack,
    keyDown: (code) => keysDown.add(code),
    keyUp: (code) => keysDown.delete(code),
    controlOf: (code) => controlOfKey(getSettings().keys, code),
    holdPad: (control) => padsHeld.add(control),
    releasePad: (control) => padsHeld.delete(control),
    holdButtons: (held) => { buttonsHeld = held; },
    steerWithStick: (value) => { analogSteer = value; },
    // Thumbs have no brake to hold, so the THROW pad says it in one go
    throwBack() {
      throwBackSec = THROW_BACK_SEC;
      tap('throw');
    },
    swapWithWheel(event) {
      const isNewFlick = event.timeStamp - wheelMovedAt > WHEEL_REST_MS;
      wheelMovedAt = event.timeStamp;
      if (isNewFlick && event.deltaY !== 0) tap('swap');
    },
  };
}
