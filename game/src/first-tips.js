// Tips for the first real races: one short line at a time, only when the moment for it has come, and only about
// something this shopper has not done yet. `learned` holds what they have done.

import { getBasketLoad } from './cart-load.js';
import { expressLanesOf } from './express-lane.js';
import { EXPRESS_LANE, SMASH } from './tuning.js';

export const RACES_WITH_TIPS = 3;
const SHOW_SEC = 7;
const REST_SEC = 5;
const MOST_TIMES = 2;
const HEAVY_LOAD = 13;

export const nothingLearned = () => ({
  pickup: false, drift: false, boost: false, throwItem: false, swap: false, slipstream: false, pad: false, throwBack: false, light: false, stunt: false, smash: false,
});

// Is there a cart in a narrow cone ahead (side 1) or behind (side -1) of the player?
function cartNear({ player, racers }, side, reach) {
  const aheadX = Math.sin(player.heading) * side;
  const aheadZ = Math.cos(player.heading) * side;
  return racers.some((other) => {
    if (other === player || other.finished) return false;
    const dx = other.x - player.x;
    const dz = other.z - player.z;
    const distance = Math.hypot(dx, dz);
    return distance > 3 && distance < reach && (dx * aheadX + dz * aheadZ) / distance > 0.93;
  });
}

const hasGoods = ({ player }) => player.basket.items.length > 0;

// In order of importance. say(keyFor) can ask for the printed name of a key; keyFor is null on touch screens.
const TIPS = [
  { id: 'pickup', isTime: () => true, say: () => 'DRIVE INTO GOODS TO STACK YOUR CART' },
  { id: 'drift', isTime: () => true, say: (keyFor) => `HOLD ${keyFor?.('drift') ?? 'DRIFT'} IN A BEND, LET GO TO SHOOT OUT` },
  { id: 'boost', isTime: ({ player }) => player.fizz >= 1, say: (keyFor) => `THE BOTTLE FIZZES: TAP ${keyFor?.('boost') ?? 'BOOST'} FOR SPEED` },
  { id: 'throwItem', isTime: hasGoods, say: (keyFor) => `TAP ${keyFor?.('throw') ?? 'THROW'} TO THROW THE TOP GOOD` },
  { id: 'slipstream', isTime: (state) => cartNear(state, 1, 16), say: () => 'TUCK IN BEHIND THAT CART: IT PULLS YOU ALONG' },
  { id: 'throwBack', isTime: (state) => hasGoods(state) && cartNear(state, -1, 14), say: (keyFor) => (keyFor ? `SOMEONE BEHIND? HOLD ${keyFor('brake')} AND TAP ${keyFor('throw')}` : 'SOMEONE BEHIND? PULL THROW DOWN') },
  { id: 'pad', isTime: ({ circuit }) => circuit.boostPads?.length > 0, say: () => 'DRIVE OVER THE ARROW PADS FOR FREE SPEED' },
  { id: 'light', isTime: ({ player, racers }) => player.liveRank > racers.length / 2 && getBasketLoad(player.basket) >= HEAVY_LOAD, say: () => 'TOO FAR BACK? THROW GOODS: A LIGHT CART IS FASTER' },
  { id: 'smash', isTime: ({ player, circuit, smashes }) => getBasketLoad(player.basket) >= SMASH.minLoad && smashes?.size < expressLanesOf(circuit).length, say: () => 'HEAVY CART? RACE THROUGH THE EXPRESS GATE: IT BREAKS' },
  { id: 'swap', isTime: ({ player }) => player.basket.items.length > 2, say: (keyFor) => `TAP ${keyFor?.('swap') ?? 'THE GOODS CARD'} TO PICK ANOTHER GOOD` },
];

export function createFirstTips(learned) {
  const timesShown = new Map();
  let current = null;
  let onScreenSec = 0;
  let restSec = 0;
  let wasHeavy = false;

  function noticeWeight({ player }) {
    const load = getBasketLoad(player.basket);
    if (load >= HEAVY_LOAD) wasHeavy = true;
    if (wasHeavy && load <= EXPRESS_LANE.maxLoad) learned.light = true;
  }

  // The words to show now, or ''.
  function read(state, dt, keyFor) {
    noticeWeight(state);
    if (current) {
      onScreenSec += dt;
      if (!learned[current.id] && onScreenSec < SHOW_SEC) return current.say(keyFor);
      current = null;
      restSec = REST_SEC;
    }
    restSec -= dt;
    if (restSec > 0) return '';
    current = TIPS.find((tip) => !learned[tip.id] && (timesShown.get(tip.id) ?? 0) < MOST_TIMES && tip.isTime(state)) ?? null;
    if (!current) return '';
    timesShown.set(current.id, (timesShown.get(current.id) ?? 0) + 1);
    onScreenSec = 0;
    return current.say(keyFor);
  }

  function startOver() {
    current = null;
    restSec = 0;
    wasHeavy = false;
  }

  return { read, startOver };
}
