// AI shopper drivers sharing the exact same cart physics as the player (zero speed cheats).
// Each of the 7 rivals follows a distinct shopping temperament, line preference, and item tactic.

import { EXPRESS_LANE, SPIN_AND_DROP } from './tuning.js';
import { canFitItem, getBasketLoad, getGoodPrice, peekTopItem } from './cart-load.js';
import { getExpressWaypoint } from './express-lane.js';

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// The next two keep a rival from pushing against a shelf for goods on its other side. The four oldest circuits
// do without them when raced forward (driversReadTheSigns is not set): their recorded races must not change.
const AISLE_REACH = 45; // metres along the lap
const PAST_THE_SHELF = 0.8; // metres short of the road's edge: no cart gets here except through an EXPRESS gate

function isInsideExpress({ trackS, lateralOffset }, { spline, driversReadTheSigns }) {
  return driversReadTheSigns && Math.abs(lateralOffset) > spline.sampleAtS(trackS).halfWidth - PAST_THE_SHELF;
}

function isInMyAisle(good, racer, { spline, driversReadTheSigns }) {
  if (!driversReadTheSigns) return true;
  const s = good.s ?? spline.projectPoint(good.x, good.z, racer.trackS).s;
  const ahead = spline.signedDeltaS(racer.trackS, s);
  return ahead > -5 && ahead < AISLE_REACH;
}

function chooseTargetPoint(racer, state, circuit) {
  const load = getBasketLoad(racer.basket);
  const spec = racer.spec;

  // 1. EXPRESS shortcut check when lightweight (<=8) and temperament favors it
  const wantsExpress =
    load <= EXPRESS_LANE.maxLoad &&
    (spec.linePref === 'express' ||
      spec.temperament === 'sprinter' ||
      (racer.lap >= 3 && load <= EXPRESS_LANE.maxLoad));

  // Whoever is already between the EXPRESS barriers drives on to the far end: goods outside are out of reach.
  if (wantsExpress || isInsideExpress(racer, circuit)) {
    const wp = getExpressWaypoint(racer, circuit);
    if (wp) return { x: wp.x, z: wp.z, isExpress: true };
  }

  // 2. Scan nearby shelf goods & dropped goods ahead if hungry for load
  const desiredLoad =
    spec.temperament === 'late-sweeper' && racer.lap < 3
      ? 6
      : spec.targetLoad;

  if (load < desiredLoad) {
    const fwdX = Math.sin(racer.heading);
    const fwdZ = Math.cos(racer.heading);
    let bestTarget = null;
    let bestScore = -Infinity;

    // Scavengers prioritize floor-dropped goods strongly
    const dropBonus = spec.temperament === 'scavenger' ? 2.2 : 1.3;
    for (const g of state.droppedGoods) {
      if (g.rollingHazardTimer > 0) continue;
      const dx = g.x - racer.x;
      const dz = g.z - racer.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 26 || dist < 1.0) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.45 || !isInMyAisle(g, racer, circuit)) continue;
      const score = (getGoodPrice(g) * dropBonus) / (dist + 4);
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { x: g.x, z: g.z, isExpress: false };
      }
    }

    for (const item of state.stock.items) {
      if (item.taken) continue;
      const dx = item.x - racer.x;
      const dz = item.z - racer.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 34 || dist < 0.4) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.35 || !isInMyAisle(item, racer, circuit)) continue;
      const price = getGoodPrice(item);
      if (spec.temperament === 'greedy' && price < 18 && load > 8) continue;
      const score = (price + 20) / (dist + 4);
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { x: item.x, z: item.z, isExpress: false };
      }
    }

    if (bestTarget) return bestTarget;
  }

  // 3. Default spline lookahead with temperament lateral bias
  const lookAhead = 14 + racer.speed * 0.32;
  let latBias = 0;
  if (spec.linePref === 'value') latBias = 2.8;
  else if (spec.linePref === 'fast') latBias = -1.6;
  else if (spec.temperament === 'late-sweeper' && racer.lap === 3) latBias = 2.6;
  else latBias = ((racer.gridIndex % 3) - 1) * 1.4;

  const pt = circuit.spline.pointAt(racer.trackS + lookAhead, latBias);
  return { x: pt.x, z: pt.z, isExpress: false };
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
  if (state.phase === 'grid') {
    return { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false };
  }

  const target = chooseTargetPoint(racer, state, circuit);
  const desiredHeading = Math.atan2(target.x - racer.x, target.z - racer.z);
  const angleErr = normalizeAngle(desiredHeading - racer.heading);

  // Remember cart-handling subtracts steer: positive angleErr (turn left) => negative steer!
  const rawSteer = Math.max(-1, Math.min(1, -angleErr * 2.1));

  // Intentional corner drifting for skilled drifters & sharp turns
  const sharpTurn = Math.abs(angleErr) > 0.42 && racer.speed > 13.5;
  const wantsDrift =
    sharpTurn &&
    !target.isExpress &&
    (racer.spec.temperament === 'drifter' || racer.spec.skill >= 0.94);

  const throttle = Math.abs(angleErr) > 1.35 ? 0.55 : racer.spec.skill;
  const useItem = decideItemThrow(racer, state, dt);

  return {
    throttle,
    brake: 0,
    steer: rawSteer,
    drift: wantsDrift,
    useItem,
  };
}
