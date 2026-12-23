// Goods-as-items system: throw/use top basket item at the cost of its dollar value.
// TV = rear shield, Watermelon = forward rolling projectile, Soda = 1.4s boost,
// Cooking Oil = rear oil slick, Toilet Paper = trailing slowdown ribbon,
// Vacuum = every loose good within reach flies into the cart for a few seconds.

import { CART, SPIN_AND_DROP } from './physics-tuning.js';
import { GOODS_CATALOG } from './goods-catalog.js';
import { popTopItem, getGoodPrice } from './cart-load.js';
import { applyBoost } from './drift-boost.js';
export { stepItemWorld } from './thrown-hazards.js';

const BOWLED_BACK_SPEED = 14; // over the floor; the carts behind come at it with 30

export function createItemWorld() {
  return {
    projectiles: [], // { uid, kind: 'watermelon', ownerId, x, z, vx, vz, ttl }
    slicks: [],      // { uid, kind: 'oil', ownerId, x, z, radius, ttl, hitIds }; ownerId is null for the pea spill
    trails: [],      // { uid, kind: 'tp', ownerId, ttl, hitCooldowns }
    usedCount: 0,
    nextHazardSeq: 1,
  };
}

// A heavier handlebar (see cart-upgrades.js) puts a moment between the key press and the throw.
// Returns true on the tick the good leaves the shopper's hand.
export function stepThrowWindup(racer, handsFree, wantsThrow, dt) {
  if (!handsFree) {
    racer.throwWindup = 0;
    return false;
  }
  if (racer.throwWindup > 0) {
    racer.throwWindup = Math.max(0, racer.throwWindup - dt);
    return racer.throwWindup === 0;
  }
  if (wantsThrow) racer.throwWindup = racer.cartMods.throwDelaySec;
  return Boolean(wantsThrow) && racer.throwWindup === 0;
}

// `backwards` bowls a melon or a turkey at whoever is behind; every other good works the way it always does.
export function useTopGoodAsItem(racer, itemWorld, { backwards = false } = {}) {
  if (racer.finished || racer.spinTimer > 0) return null;

  const item = popTopItem(racer.basket);
  if (!item) {
    return { type: 'empty-use', racerId: racer.id, isPlayer: racer.isPlayer };
  }

  itemWorld.usedCount += 1;
  racer.itemsUsedCount += 1;
  const spec = GOODS_CATALOG[item.goodId];
  const lostPrice = getGoodPrice(item);
  const fwdX = Math.sin(racer.heading);
  const fwdZ = Math.cos(racer.heading);

  if (item.goodId === 'tv') {
    racer.shieldActive = true;
    return {
      type: 'item-used',
      goodId: 'tv',
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      lostPrice,
      label: 'TV SHIELD ON',
      x: racer.x,
      z: racer.z,
    };
  }

  if (item.goodId === 'soda') {
    applyBoost(racer.drift, spec.boostDuration, spec.boostSpeed);
    return {
      type: 'item-used',
      goodId: 'soda',
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      lostPrice,
      label: 'SODA FIZZ BOOST!',
      x: racer.x,
      z: racer.z,
    };
  }

  if (item.goodId === 'vacuum') {
    racer.vacuumTimer = SPIN_AND_DROP.vacuumDurationSec;
    return {
      type: 'item-used',
      goodId: 'vacuum',
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      lostPrice,
      label: 'VACUUM ON!',
      x: racer.x,
      z: racer.z,
    };
  }

  if (item.goodId === 'watermelon' || item.goodId === 'turkey') {
    const isTurkey = item.goodId === 'turkey';
    const way = backwards ? -1 : 1;
    const launchSpeed = way * (backwards ? BOWLED_BACK_SPEED : Math.max(isTurkey ? 27 : 24, racer.speed + (isTurkey ? 21 : 18)));
    itemWorld.projectiles.push({
      uid: `proj-${itemWorld.nextHazardSeq++}`,
      kind: isTurkey ? 'turkey' : 'watermelon',
      golden: item.golden,
      ownerId: racer.id,
      x: racer.x + fwdX * 2.1 * way,
      z: racer.z + fwdZ * 2.1 * way,
      vx: fwdX * launchSpeed,
      vz: fwdZ * launchSpeed,
      ttl: isTurkey ? 4.8 : 4.2,
      spinAngle: 0,
      pierceLeft: isTurkey ? 2 : 1,
      hitIds: new Set(),
    });
    return {
      type: 'item-used',
      goodId: item.goodId,
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      lostPrice,
      behind: backwards,
      label: isTurkey ? 'FROZEN TURKEY SLIDE!' : 'MELON BOWLED!',
      x: racer.x,
      z: racer.z,
    };
  }

  if (item.goodId === 'oil' || item.goodId === 'flour') {
    const isFlour = item.goodId === 'flour';
    itemWorld.slicks.push({
      uid: `${isFlour ? 'flour' : 'slick'}-${itemWorld.nextHazardSeq++}`,
      kind: isFlour ? 'flour' : 'oil',
      ownerId: racer.id,
      x: racer.x - fwdX * 2.5,
      z: racer.z - fwdZ * 2.5,
      s: racer.trackS - 2.5,
      lateral: racer.lateralOffset,
      radius: isFlour ? 3.2 : 1.9,
      ttl: isFlour ? SPIN_AND_DROP.flourCloudDurationSec : SPIN_AND_DROP.oilLastsSec,
      graceTimer: 0.4,
      hitIds: new Set(),
    });
    return {
      type: 'item-used',
      goodId: item.goodId,
      racerId: racer.id,
      isPlayer: racer.isPlayer,
      lostPrice,
      label: isFlour ? 'FLOUR CLOUD POOF!' : 'OIL SLICK DROPPED!',
      x: racer.x,
      z: racer.z,
    };
  }

  // Toilet Paper: trailing slowdown ribbon behind cart
  itemWorld.trails.push({
    uid: `tp-${itemWorld.nextHazardSeq++}`,
    kind: 'tp',
    ownerId: racer.id,
    ttl: 3.6,
    hitIds: new Set(),
  });
  return {
    type: 'item-used',
    goodId: 'tp',
    racerId: racer.id,
    isPlayer: racer.isPlayer,
    lostPrice,
    label: 'TP STREAMER OUT!',
    x: racer.x,
    z: racer.z,
  };
}
