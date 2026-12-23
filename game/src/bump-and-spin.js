// Single-spin hit resolution, invulnerability grace window, top-load dropping,
// and floor-scattered pickupable dropped goods clamped inside track bounds.

import { SPIN_AND_DROP } from './tuning.js';
import { canFitItem, getGoodPrice, getPickupReach, popItemsUpToLoad, pushBasketItem } from './cart-load.js';
import { cancelDriftCharge } from './drift-boost.js';

// Only a good thrown by somebody else knocks goods out of a cart: a forklift or a rolling melon costs time enough.
export function applySingleSpinHit(target, attackerId, sourceKind, droppedGoods, circuit, rng) {
  if (target.finished) return null;

  // Invulnerability prevents stun-lock: three watermelons in a row still spin only once!
  if (target.spinTimer > 0 || target.invulnTimer > 0) {
    return null;
  }

  // CRT TV shield absorbs one full hit cleanly
  if (target.shieldActive) {
    target.shieldActive = false;
    target.invulnTimer = 0.6;
    return {
      type: 'shield-block',
      racerId: target.id,
      attackerId,
      sourceKind,
      isPlayer: target.isPlayer,
      x: target.x,
      z: target.z,
    };
  }

  const { spinSec, spillLoad } = target.cartMods;
  target.spinTimer = spinSec;
  target.invulnTimer = spinSec + SPIN_AND_DROP.invulnerableAfterSpinSec;
  target.timesSpun += 1;
  cancelDriftCharge(target.drift);

  const wasThrown = attackerId !== null && attackerId !== target.id;
  const dropped = wasThrown ? popItemsUpToLoad(target.basket, spillLoad) : [];
  const droppedInfo = [];

  for (let i = 0; i < dropped.length; i++) {
    const item = dropped[i];
    const angle = (i / Math.max(1, dropped.length)) * Math.PI * 2 + rng.range(-0.4, 0.4);
    const speed = rng.range(SPIN_AND_DROP.dropScatterSpeedMin, SPIN_AND_DROP.dropScatterSpeedMax);
    const dObj = {
      uid: item.uid,
      goodId: item.goodId,
      golden: item.golden,
      lapsThawed: item.lapsThawed,
      x: target.x + Math.cos(angle) * 0.9,
      z: target.z + Math.sin(angle) * 0.9,
      vx: Math.cos(angle) * speed,
      vz: Math.sin(angle) * speed,
      pickupDelay: SPIN_AND_DROP.dropPickupDelaySec,
      rollingHazardTimer: 0,
      ownerId: target.id,
      source: 'drop',
    };
    droppedGoods.push(dObj);
    droppedInfo.push({ goodId: item.goodId, golden: item.golden, price: getGoodPrice(item) });
  }

  return {
    type: 'spin-hit',
    racerId: target.id,
    attackerId,
    sourceKind,
    isPlayer: target.isPlayer,
    droppedCount: dropped.length,
    droppedInfo,
    x: target.x,
    z: target.z,
  };
}

export function stepDroppedGoods(droppedGoods, racers, circuit, dt, onPyramidHit) {
  const events = [];

  for (let i = droppedGoods.length - 1; i >= 0; i--) {
    const g = droppedGoods[i];
    if (g.pickupDelay > 0) g.pickupDelay = Math.max(0, g.pickupDelay - dt);
    if (g.rollingHazardTimer > 0) g.rollingHazardTimer = Math.max(0, g.rollingHazardTimer - dt);

    if (g.s === undefined || Math.abs(g.vx) > 0.05 || Math.abs(g.vz) > 0.05) {
      g.x += g.vx * dt;
      g.z += g.vz * dt;
      const damp = Math.exp(-3.4 * dt);
      g.vx *= damp;
      g.vz *= damp;

      // Clamp scattered goods inside track corridor so nothing escapes out of bounds
      const proj = circuit.spline.projectPoint(g.x, g.z);
      const maxLat = proj.frame.halfWidth - 1.1;
      g.s = proj.s;
      g.lateral = Math.max(-maxLat, Math.min(maxLat, proj.lateral));
      if (Math.abs(proj.lateral) > maxLat) {
        const clamped = Math.sign(proj.lateral) * maxLat;
        g.x = proj.frame.x + proj.frame.rightX * clamped;
        g.z = proj.frame.z + proj.frame.rightZ * clamped;
        g.vx *= -0.5;
        g.vz *= -0.5;
      }
    }

    // Pyramid melons while rolling fast act as hazards before settling into pickupable melons
    if (g.rollingHazardTimer > 0 && Math.hypot(g.vx, g.vz) > 3.2) {
      for (const racer of racers) {
        if (racer.finished || racer.spinTimer > 0 || racer.invulnTimer > 0) continue;
        const dx = racer.x - g.x;
        const dz = racer.z - g.z;
        if (dx * dx + dz * dz <= 1.45 * 1.45) {
          g.rollingHazardTimer = 0;
          g.vx *= 0.25;
          g.vz *= 0.25;
          const res = onPyramidHit?.(racer);
          if (res) events.push(res);
          break;
        }
      }
      continue;
    }

    // Pickup resolution (anyone can pick up dropped goods!)
    let bestRacer = null;
    let bestD2 = Infinity;
    for (const racer of racers) {
      if (racer.finished || racer.spinTimer > 0) continue;
      if (g.pickupDelay > 0 && racer.id === g.ownerId) continue;
      const dx = racer.x - g.x;
      const dz = racer.z - g.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestD2 && d2 <= getPickupReach(racer) ** 2) {
        bestD2 = d2;
        bestRacer = racer;
      }
    }

    if (bestRacer && canFitItem(bestRacer.basket, g)) {
      pushBasketItem(bestRacer.basket, g);
      bestRacer.pickupBounce = 0.25;
      bestRacer.itemsPickedCount += 1;
      droppedGoods.splice(i, 1);
      events.push({
        type: 'pickup-dropped',
        racerId: bestRacer.id,
        isPlayer: bestRacer.isPlayer,
        uid: g.uid,
        goodId: g.goodId,
        golden: g.golden,
        price: getGoodPrice(g),
        x: g.x,
        z: g.z,
      });
    }
  }

  return events;
}
