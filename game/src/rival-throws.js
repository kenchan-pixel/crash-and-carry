// When a rival throws: bowls at the cart in front or the one behind, drops a slick for whoever follows, drinks,
// hides behind a TV. The player is left alone for a while after every attack, whoever it came from.

import { SPIN_AND_DROP } from './tuning.js';
import { canFitItem, getBasketLoad, peekTopItem } from './cart-load.js';

const NOTHING = Object.freeze({ useItem: false, aimBack: false, swapTap: false });
const THROW = Object.freeze({ ...NOTHING, useItem: true });
const PLAYER_PEACE_SEC = 6;
const MOST_SLICKS = 3; // on the floor of the whole shop before rivals stop adding to them
const REST_SEC = { bowl: 5, drop: 8, use: 4.5, swap: 1.2 };

export const isPlayerAtPeace = ({ raceElapsedSec, playerPeaceUntil = 0 }) => raceElapsedSec < playerPeaceUntil;

export function endPlayerPeace(state) {
  state.playerPeaceUntil = state.raceElapsedSec + PLAYER_PEACE_SEC;
}

// The nearest cart in a narrow cone ahead (way 1) or behind (way -1).
export function cartInLine(racer, state, way, nearest, farthest, cone) {
  const [sin, cos] = [Math.sin(racer.heading) * way, Math.cos(racer.heading) * way];
  let best = null;
  let bestDist = farthest;
  for (const other of state.racers) {
    if (other === racer || other.finished || other.spinTimer > 0 || (other.isPlayer && isPlayerAtPeace(state))) continue;
    const dx = other.x - racer.x;
    const dz = other.z - racer.z;
    const dist = Math.hypot(dx, dz);
    if (dist > nearest && dist < bestDist && (dx * sin + dz * cos) / dist > cone) [best, bestDist] = [other, dist];
  }
  return best;
}

// Goods a running vacuum would catch within the next car length or two, if the cart has room for them.
function countGoodsInSuction(racer, state) {
  const aheadX = racer.x + Math.sin(racer.heading) * 5;
  const aheadZ = racer.z + Math.cos(racer.heading) * 5;
  return [...state.stock.items, ...state.droppedGoods].filter(
    (good) => !good.taken && canFitItem(racer.basket, good) && Math.hypot(good.x - aheadX, good.z - aheadZ) < SPIN_AND_DROP.vacuumRadius
  ).length;
}

function isWorthUsing(goodId, racer, state) {
  if (goodId === 'tv') return !racer.shieldActive && racer.lap >= 2 && getBasketLoad(racer.basket) >= 12;
  if (goodId === 'vacuum') return countGoodsInSuction(racer, state) >= 2;
  return racer.liveRank > 2 && racer.lap >= 2 && racer.drift.boostTimer <= 0; // soda
}

export function decideThrow(racer, state, dt) {
  racer.aiThrowCooldown = Math.max(0, racer.aiThrowCooldown - dt);
  const { items } = racer.basket;
  // Nobody throws away their very last good: an empty basket pays nothing
  if (racer.aiThrowCooldown > 0 || racer.spinTimer > 0 || items.length <= 1) return NOTHING;
  const { goodId } = peekTopItem(racer.basket);
  const { throwAggro } = racer.spec;
  const act = (rest, keys, victim = null) => {
    racer.aiThrowCooldown = REST_SEC[rest];
    if (victim?.isPlayer) endPlayerPeace(state);
    return keys;
  };

  if (goodId === 'watermelon' || goodId === 'turkey') {
    const front = cartInLine(racer, state, 1, 5, 24, 0.94);
    const back = front ? null : cartInLine(racer, state, -1, 5, 14, 0.94);
    if ((front || back) && state.rng.next() < throwAggro * 0.12) return act('bowl', { ...THROW, aimBack: Boolean(back) }, front ?? back);
  } else if (goodId === 'oil' || goodId === 'tp' || goodId === 'flour') {
    const isFloorFull = goodId !== 'tp' && state.itemWorld.slicks.filter(({ ownerId }) => ownerId).length >= MOST_SLICKS;
    const back = isFloorFull ? null : cartInLine(racer, state, -1, 4, 14, 0.8);
    if (back && state.rng.next() < throwAggro * 0.1) return act('drop', THROW, back);
  } else if (isWorthUsing(goodId, racer, state)) {
    return act('use', THROW);
  }
  // Somebody to throw at but the wrong good on top: bring the next one up
  const wantsMelon = items.length > 1 && items.some((good) => good.goodId === 'watermelon' || good.goodId === 'turkey');
  if (wantsMelon && goodId !== 'watermelon' && goodId !== 'turkey' && cartInLine(racer, state, 1, 6, 18, 0.96) && state.rng.next() < throwAggro * 0.05) {
    return act('swap', { ...NOTHING, swapTap: true });
  }
  return NOTHING;
}
