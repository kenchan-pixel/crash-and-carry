// The shopper's hands: which keys are down, which taps are waiting, and the eased steering wheel.
// Keyboard, mouse and the touch pads all write here; the race reads one input per simulation tick.

import { controlOfKey } from './key-bindings.js';
import { SIM } from './tuning.js';

const SECONDS_TO_FULL_LOCK = 0.15;
const SECONDS_TO_CENTRE = 0.07;

// getBindings() answers the key list of every control, see key-bindings.js
export function createShopperControls(getBindings) {
  const keysDown = new Set();
  const padsHeld = new Set();
  const taps = { push: false, hop: false, throwItem: false };
  let wheel = 0;

  function read(autoPush) {
    const bindings = getBindings();
    const isHeld = (control) => padsHeld.has(control) || bindings[control].some((code) => keysDown.has(code));

    // Keys are on or off; ease the wheel over so a tap nudges the cart and a hold commits to the turn.
    const wanted = (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0);
    const straightening = wanted === 0 || wanted * wheel < 0;
    const step = SIM.fixedDt / (straightening ? SECONDS_TO_CENTRE : SECONDS_TO_FULL_LOCK);
    wheel += Math.max(-step, Math.min(step, wanted - wheel));

    const input = {
      throttle: isHeld('drive') ? 1 : 0,
      brake: isHeld('brake') ? 1 : 0,
      steer: wheel,
      drift: isHeld('drift'),
      useItem: taps.throwItem,
      pushTap: taps.push,
      hopTap: taps.hop,
      autoPush: Boolean(autoPush),
    };
    clearTaps();
    return input;
  }

  function clearTaps() {
    taps.push = taps.hop = taps.throwItem = false;
  }

  function letGo() {
    keysDown.clear();
    padsHeld.clear();
    wheel = 0;
    clearTaps();
  }

  return {
    taps,
    read,
    letGo,
    clearTaps,
    keyDown: (code) => keysDown.add(code),
    keyUp: (code) => keysDown.delete(code),
    controlOf: (code) => controlOfKey(getBindings(), code),
    holdPad: (control) => padsHeld.add(control),
    releasePad: (control) => padsHeld.delete(control),
  };
}
