// The comeback throw: a cart in the back half of the field that throws or uses a heavy good is suddenly light
// and shoots forward for a moment, more so the further back it is. The same for the player and the rivals.

import { applyBoost } from './drift-boost.js';
import { GOODS_CATALOG } from './goods-catalog.js';
import { COMEBACK_THROW } from './physics-tuning.js';

const between = ([least, most], share) => least + (most - least) * share;

// Alone in the store (TIME TRIAL) nobody is behind.
export const isInBackHalf = ({ liveRank }, racerCount) => racerCount > 1 && liveRank > racerCount / 2;

// `thrown` is the item-used event of this tick. Returns the event of the kick, or null if there is none.
// The kick is a boost like any other: next to a stronger one it adds nothing.
export function kickLighterCart(racer, thrown, racerCount) {
  const { weight } = GOODS_CATALOG[thrown.goodId];
  if (weight < COMEBACK_THROW.leastWeight || !isInBackHalf(racer, racerCount)) return null;
  const foremost = Math.floor(racerCount / 2) + 1;
  const howFarBack = racerCount > foremost ? (racer.liveRank - foremost) / (racerCount - foremost) : 1;
  applyBoost(racer.drift, between(COMEBACK_THROW.boostSec, howFarBack), between(COMEBACK_THROW.boostSpeed, howFarBack));
  return { type: 'lighter', racerId: racer.id, isPlayer: racer.isPlayer, x: racer.x, z: racer.z, weight };
}
