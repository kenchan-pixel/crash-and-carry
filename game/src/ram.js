// Ramming: a cart on a boost that runs into another shoves it aside and knocks the top good off its pile.
// The good lies on the floor for whoever comes by first. Nobody spins from a ram.

import { getGoodPrice, popTopItem } from './cart-load.js';
import { RAM } from './physics-tuning.js';

// The launch everybody gets at GO fades and does not count: the whole grid would ram itself apart.
const isCharging = ({ drift, push }) => push.mode === 'seated' && drift.boosts.some((boost) => !boost.fades);

const speedAlong = ({ speed, heading }, nx, nz) => speed * (Math.sin(heading) * nx + Math.cos(heading) * nz);

function canBeRammed({ finished, spinTimer, invulnTimer, ramRest, push }) {
  return !finished && !(spinTimer > 0) && !(invulnTimer > 0) && !(ramRest > 0) && push.mode === 'seated';
}

function ram(attacker, victim, nx, nz, droppedGoods) {
  victim.ramRest = RAM.restSec;
  victim.wobbleTimer = RAM.wobbleSec;
  victim.shoveX = nx * RAM.shoveSpeed;
  victim.shoveZ = nz * RAM.shoveSpeed;
  const { x, z } = victim;
  const who = { racerId: victim.id, attackerId: attacker.id, isPlayer: victim.isPlayer, byPlayer: attacker.isPlayer, x, z };
  if (victim.shieldActive) {
    victim.shieldActive = false;
    return { ...who, type: 'shield-block', sourceKind: 'ram' };
  }
  const good = popTopItem(victim.basket);
  if (good) {
    droppedGoods.push({
      ...good,
      x: x + nx * 0.9,
      z: z + nz * 0.9,
      vx: nx * RAM.goodFlies + Math.sin(victim.heading) * victim.speed * 0.6,
      vz: nz * RAM.goodFlies + Math.cos(victim.heading) * victim.speed * 0.6,
      pickupDelay: RAM.ownerWaitsSec,
      rollingHazardTimer: 0,
      ownerId: victim.id,
      source: 'ram',
    });
  }
  return { ...who, type: 'ram', goodId: good?.goodId ?? null, golden: Boolean(good?.golden), price: good ? getGoodPrice(good) : 0 };
}

// `bumps` are the pairs of carts that touched this tick, with (nx, nz) pointing from a to b.
export function ramCarts(bumps, droppedGoods) {
  const events = [];
  for (const { a, b, nx, nz } of bumps) {
    const aHits = speedAlong(a, nx, nz);
    const bHits = -speedAlong(b, nx, nz);
    if (aHits + bHits < RAM.leastClosing) continue;
    const [attacker, victim, side] = aHits >= bHits ? [a, b, 1] : [b, a, -1];
    if (isCharging(attacker) && canBeRammed(victim)) events.push(ram(attacker, victim, nx * side, nz * side, droppedGoods));
  }
  return events;
}
