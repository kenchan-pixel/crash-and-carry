// Steps active thrown hazards on the floor: rolling melons/turkeys, oil/flour slicks, and TP ribbons.

import { CART, SPIN_AND_DROP } from './physics-tuning.js';

// Moves a thrown good along the floor and bounces it gently off the shelves, so that it stays in the aisle.
// `nearS` is roughly how far along the lap it is, if the caller knows. Returns where that turned out to be.
export function rollOn(p, spline, dt, nearS = null) {
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  const proj = spline.projectPoint(p.x, p.z, nearS);
  const maxLat = proj.frame.halfWidth - 0.6;
  if (Math.abs(proj.lateral) > maxLat) {
    const clamped = Math.sign(proj.lateral) * maxLat;
    p.x = proj.frame.x + proj.frame.rightX * clamped;
    p.z = proj.frame.z + proj.frame.rightZ * clamped;
    const vn = p.vx * proj.frame.rightX + p.vz * proj.frame.rightZ;
    p.vx -= 2 * vn * proj.frame.rightX * 0.85;
    p.vz -= 2 * vn * proj.frame.rightZ * 0.85;
  }
  return proj;
}

export function stepItemWorld(itemWorld, racers, circuit, dt, onSpinHit) {
  const events = [];

  // 1. Step rolling watermelon projectiles
  for (let i = itemWorld.projectiles.length - 1; i >= 0; i--) {
    const p = itemWorld.projectiles[i];
    p.ttl -= dt;
    p.spinAngle += dt * 15;
    rollOn(p, circuit.spline, dt);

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

  // 2. Step cooking oil slicks (each slick hits any single racer at most once; peas once a lap, see pea-spill.js)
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
          events.push({ type: 'shield-block', racerId: target.id, attackerId: s.ownerId, isPlayer: target.isPlayer, x: target.x, z: target.z });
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
            sourceKind: s.kind,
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
          events.push({ type: 'shield-block', racerId: target.id, attackerId: owner.id, isPlayer: target.isPlayer, x: target.x, z: target.z });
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
