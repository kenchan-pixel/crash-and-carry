// The shopper's hands: which keys are down, which taps are waiting, and the eased steering wheel.
// Keyboard, mouse and the touch pads all write here; the race reads one input per simulation tick.

import { SIM } from './tuning.js';

const SECONDS_TO_FULL_LOCK = 0.15;
const SECONDS_TO_CENTRE = 0.07;

export function createShopperControls() {
  const keys = new Set();
  const taps = { push: false, hop: false, throwItem: false };
  let wheel = 0;

  const down = (...codes) => codes.some((code) => keys.has(code));

  function read(autoPush) {
    // Keys are on or off; ease the wheel over so a tap nudges the cart and a hold commits to the turn.
    const wanted = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
    const straightening = wanted === 0 || wanted * wheel < 0;
    const step = SIM.fixedDt / (straightening ? SECONDS_TO_CENTRE : SECONDS_TO_FULL_LOCK);
    wheel += Math.max(-step, Math.min(step, wanted - wheel));

    const input = {
      throttle: down('KeyW', 'ArrowUp') ? 1 : 0,
      brake: down('KeyS', 'ArrowDown') ? 1 : 0,
      steer: wheel,
      drift: down('Space', 'ShiftLeft', 'ShiftRight'),
      useItem: taps.throwItem,
      pushTap: taps.push,
      hopTap: taps.hop,
      autoPush: Boolean(autoPush),
    };
    taps.push = taps.hop = taps.throwItem = false;
    return input;
  }

  function letGo() {
    keys.clear();
    wheel = 0;
    taps.push = taps.hop = taps.throwItem = false;
  }

  return { keys, taps, read, letGo };
}
