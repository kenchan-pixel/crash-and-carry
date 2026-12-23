// Goods-as-items system: throw/use top basket item at the cost of its dollar value.
// TV = rear shield, Watermelon = forward rolling projectile, Soda = 1.4s boost,
// Cooking Oil = rear oil slick, Toilet Paper = trailing slowdown ribbon,
// Vacuum = every loose good within reach flies into the cart for a few seconds.

import { CART, GOODS_CATALOG, SPIN_AND_DROP } from './tuning.js';
import { popTopItem, getGoodPrice } from './cart-load.js';
import { applyBoost } from './drift-boost.js';

const BOWLED_BACK_SPEED = 14; // over the floor; the carts behind come at it with 30

export function createItemWorld() {
  return {
    projectiles: [], // { uid, kind: 'watermelon', ownerId, x, z, vx, vz, ttl }
    slicks: [],      // { uid, kind: 'oil', ownerId, x, z, radius, ttl, hitIds }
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

export function stepItemWorld(itemWorld, racers, circuit, dt, onSpinHit) {
  const events = [];

  // 1. Step rolling watermelon projectiles
  for (let i = itemWorld.projectiles.length - 1; i >= 0; i--) {
    const p = itemWorld.projectiles[i];
    p.ttl -= dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.spinAngle += dt * 15;

    // Bounce gently off track walls so melons stay inside aisles
    const proj = circuit.spline.projectPoint(p.x, p.z);
    const maxLat = proj.frame.halfWidth - 0.6;
    if (Math.abs(proj.lateral) > maxLat) {
      const clamped = Math.sign(proj.lateral) * maxLat;
      p.x = proj.frame.x + proj.frame.rightX * clamped;
      p.z = proj.frame.z + proj.frame.rightZ * clamped;
      const vn = p.vx * proj.frame.rightX + p.vz * proj.frame.rightZ;
      p.vx -= 2 * vn * proj.frame.rightX * 0.85;
      p.vz -= 2 * vn * proj.frame.rightZ * 0.85;
    }

    let spent = false;
    const hitRadSq = (CART.radius + 0.55) * (CART.radius + 0.55);
    for (const target of racers) {
      if (target.id === p.ownerId && p.ttl > 3.7) continue;
      if (target.finished || (p.hitIds && p.hitIds.has(target.id))) continue;
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      if (dx * dx + dz * dz <= hitRadSq) {
        if (p.hitIds) p.hitIds.add(target.id);
        const res = onSpinHit(target, p.ownerId, p.kind);
        if (res) events.push(res);
        p.pierceLeft = (p.pierceLeft ?? 1) - 1;
        if (p.pierceLeft <= 0) {
          spent = true;
          break;
        }
      }
    }

    if (spent || p.ttl <= 0) {
      itemWorld.projectiles.splice(i, 1);
    }
  }

  // 2. Step cooking oil slicks (each slick hits any single racer at most once)
  for (let i = itemWorld.slicks.length - 1; i >= 0; i--) {
    const s = itemWorld.slicks[i];
    s.ttl -= dt;
    if (s.graceTimer > 0) s.graceTimer = Math.max(0, s.graceTimer - dt);

    const hitRadSq = (s.radius + CART.radius * 0.6) ** 2;
    for (const target of racers) {
      if (target.finished || target.invulnTimer > 0 || s.hitIds.has(target.id)) continue;
      if (target.id === s.ownerId && s.graceTimer > 0) continue;
      const dx = target.x - s.x;
      const dz = target.z - s.z;
      if (dx * dx + dz * dz <= hitRadSq) {
        s.hitIds.add(target.id);
        if (target.shieldActive) {
          target.shieldActive = false;
          events.push({ type: 'shield-block', racerId: target.id, isPlayer: target.isPlayer, x: target.x, z: target.z });
        } else if (s.kind === 'flour') {
          target.slowTimer = Math.max(target.slowTimer, SPIN_AND_DROP.flourSlowDurationSec);
          target.slowFactor = Math.min(target.slowFactor, SPIN_AND_DROP.flourSlowFactor);
          events.push({
            type: 'flour-cloud',
            racerId: target.id,
            attackerId: s.ownerId,
            isPlayer: target.isPlayer,
            x: target.x,
            z: target.z,
          });
        } else {
          target.slowTimer = Math.max(target.slowTimer, SPIN_AND_DROP.oilSlowDurationSec);
          target.slowFactor = Math.min(target.slowFactor, SPIN_AND_DROP.oilSlowFactor);
          target.speed *= 0.72;
          events.push({
            type: 'oil-slip',
            racerId: target.id,
            attackerId: s.ownerId,
            isPlayer: target.isPlayer,
            x: target.x,
            z: target.z,
          });
        }
      }
    }

    if (s.ttl <= 0) itemWorld.slicks.splice(i, 1);
  }

  // 3. Step Toilet Paper trailing ribbons behind owner
  const racerById = new Map(racers.map((r) => [r.id, r]));
  for (let i = itemWorld.trails.length - 1; i >= 0; i--) {
    const tr = itemWorld.trails[i];
    tr.ttl -= dt;
    const owner = racerById.get(tr.ownerId);
    if (!owner || tr.ttl <= 0) {
      itemWorld.trails.splice(i, 1);
      continue;
    }

    const fwdX = Math.sin(owner.heading);
    const fwdZ = Math.cos(owner.heading);
    const tailX = owner.x - fwdX * 4.2;
    const tailZ = owner.z - fwdZ * 4.2;

    for (const target of racers) {
      if (target.id === owner.id || target.finished || tr.hitIds.has(target.id)) continue;
      const dx = target.x - tailX;
      const dz = target.z - tailZ;
      if (dx * dx + dz * dz <= 3.1 * 3.1) {
        tr.hitIds.add(target.id);
        if (target.shieldActive) {
          target.shieldActive = false;
          events.push({ type: 'shield-block', racerId: target.id, isPlayer: target.isPlayer, x: target.x, z: target.z });
        } else {
          target.slowTimer = Math.max(target.slowTimer, SPIN_AND_DROP.tpSlowDurationSec);
          target.slowFactor = Math.min(target.slowFactor, SPIN_AND_DROP.tpSlowFactor);
          events.push({
            type: 'tp-snag',
            racerId: target.id,
            attackerId: owner.id,
            isPlayer: target.isPlayer,
            x: target.x,
            z: target.z,
          });
        }
      }
    }
  }

  return events;
}
