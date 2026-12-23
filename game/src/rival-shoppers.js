// The seven rivals: what each one goes for, when they throw, and how keenly they drift. They sit in the same
// carts as the player and use the same hands as the replay driver (cart-driver.js).

import { EXPRESS_LANE, SPIN_AND_DROP } from './tuning.js';
import { canFitItem, getBasketLoad, getGoodPrice, peekTopItem } from './cart-load.js';
import { driveToward } from './cart-driver.js';
import { getExpressWaypoint } from './express-lane.js';
import { racingLineOf } from './racing-line.js';

const NO_KEYS = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false });
const SEES_GOODS = 34; // metres along the lap
const SHELF_ROOM = 2.2;

const clampSide = (side, halfWidth) => Math.max(SHELF_ROOM - halfWidth, Math.min(halfWidth - SHELF_ROOM, side));

function appetite({ spec, lap }) {
  return spec.temperament === 'late-sweeper' && lap < 3 ? 6 : spec.targetLoad;
}

// The best good a cart can still swing over to, measured along the aisle so that nobody aims through a shelf.
function chooseGood(racer, state, spline) {
  const { spec } = racer;
  const load = getBasketLoad(racer.basket);
  if (load >= appetite(racer)) return null;
  let best = null;
  let bestScore = 0;
  const consider = (good, bonus) => {
    const ahead = spline.signedDeltaS(racer.trackS, good.s);
    if (ahead < 3 || ahead > SEES_GOODS) return;
    if (Math.abs(good.lateral - racer.lateralOffset) > 1 + ahead * 0.3) return;
    const price = getGoodPrice(good);
    if (spec.temperament === 'greedy' && price < 18 && load > 8) return;
    const score = ((price + 20) * bonus) / (ahead + 6);
    if (score > bestScore && canFitItem(racer.basket, good)) [best, bestScore] = [{ ahead, side: good.lateral }, score];
  };
  for (const item of state.stock.items) if (!item.taken) consider(item, 1);
  const floorBonus = spec.temperament === 'scavenger' ? 2 : 1.2;
  for (const good of state.droppedGoods) if (good.s !== undefined && !(good.rollingHazardTimer > 0)) consider(good, floorBonus);
  return best;
}

function favouriteSide({ spec, gridIndex, lap }) {
  if (spec.linePref === 'value') return 1.6;
  if (spec.linePref === 'fast') return 0;
  if (spec.temperament === 'late-sweeper' && lap === 3) return 1.4;
  return ((gridIndex % 3) - 1) * 0.9;
}

function chooseTarget(racer, state, circuit) {
  const { spline } = circuit;
  const { spec, trackS, speed } = racer;
  const load = getBasketLoad(racer.basket);
  const likesExpress = spec.linePref === 'express' || spec.temperament === 'sprinter' || racer.lap >= 3;
  const isInside = Math.abs(racer.lateralOffset) > spline.sampleAtS(trackS).halfWidth - 0.8;
  if (load <= EXPRESS_LANE.maxLoad && (likesExpress || isInside)) {
    const waypoint = getExpressWaypoint(racer, circuit);
    if (waypoint) return { x: waypoint.x, z: waypoint.z, isExpress: true };
  }

  const good = chooseGood(racer, state, spline);
  const lookAhead = 7 + speed * 0.42;
  const ahead = good ? Math.max(5, Math.min(lookAhead, good.ahead)) : lookAhead;
  const s = trackS + ahead;
  const side = good ? good.side : racingLineOf(spline).sideAt(s) + favouriteSide(racer);
  return spline.pointAt(s, clampSide(side, spline.sampleAtS(s).halfWidth));
}

// Goods a running vacuum would catch within the next car length or two, if the cart has room for them.
function countGoodsInSuction(racer, state) {
  const aheadX = racer.x + Math.sin(racer.heading) * 5;
  const aheadZ = racer.z + Math.cos(racer.heading) * 5;
  return [...state.stock.items, ...state.droppedGoods].filter(
    (good) =>
      !good.taken &&
      canFitItem(racer.basket, good) &&
      Math.hypot(good.x - aheadX, good.z - aheadZ) < SPIN_AND_DROP.vacuumRadius
  ).length;
}

function decideItemThrow(racer, state, dt) {
  racer.aiThrowCooldown = Math.max(0, racer.aiThrowCooldown - dt);
  if (racer.aiThrowCooldown > 0 || racer.spinTimer > 0) return false;

  const top = peekTopItem(racer.basket);
  if (!top) return false;
  // Never throw away the very last item in the basket (empty basket = $0 TOTAL DUE!)
  if (racer.basket.items.length <= 1) return false;

  const fwdX = Math.sin(racer.heading);
  const fwdZ = Math.cos(racer.heading);

  if (top.goodId === 'tv' && !racer.shieldActive) {
    // Protect big baskets on Lap 2-3
    if (racer.lap >= 2 && getBasketLoad(racer.basket) >= 12) {
      racer.aiThrowCooldown = 4.5;
      return true;
    }
    return false;
  }

  if (top.goodId === 'vacuum') {
    // Worth its price only where at least two goods lie close together
    if (countGoodsInSuction(racer, state) >= 2) {
      racer.aiThrowCooldown = 4.0;
      return true;
    }
    return false;
  }

  if (top.goodId === 'soda') {
    // Use soda boost when behind leader or on final lap straight
    if (racer.liveRank > 2 && racer.drift.boostTimer <= 0 && racer.lap >= 2) {
      racer.aiThrowCooldown = 4.0;
      return true;
    }
    return false;
  }

  if (top.goodId === 'watermelon') {
    for (const other of state.racers) {
      if (other.id === racer.id || other.finished) continue;
      const dx = other.x - racer.x;
      const dz = other.z - racer.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 5 && dist < 24) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.92 && state.rng.next() < racer.spec.throwAggro * 0.16) {
          racer.aiThrowCooldown = 4.8;
          return true;
        }
      }
    }
    return false;
  }

  if (top.goodId === 'oil' || top.goodId === 'tp') {
    for (const other of state.racers) {
      if (other.id === racer.id || other.finished) continue;
      const dx = other.x - racer.x;
      const dz = other.z - racer.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.5 && dist < 14) {
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot < -0.78 && state.rng.next() < racer.spec.throwAggro * 0.14) {
          racer.aiThrowCooldown = 4.2;
          return true;
        }
      }
    }
  }

  return false;
}

export function computeRivalInput(racer, state, circuit, dt) {
  if (state.phase === 'grid') return NO_KEYS;
  const { spec } = racer;
  const target = chooseTarget(racer, state, circuit);
  const drifts = spec.temperament === 'drifter' ? 1.3 : spec.skill >= 0.97 ? 1 : 0.8;
  const keys = driveToward(target, racer, circuit, racer.hands, { drifts, throttle: spec.skill });
  return { ...keys, useItem: decideItemThrow(racer, state, dt) };
}
