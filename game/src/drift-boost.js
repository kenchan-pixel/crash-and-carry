// Drifting: a hop, a slide along an arc with the nose turned into the bend, three charge tiers and the
// kick on release. Also keeps every speed boost a cart is living on, whatever gave it.

import { DRIFT } from './physics-tuning.js';

const SLIDE_IN_PER_SEC = 10;
const SNAP_BACK_PER_SEC = 20;

export function createDriftState() {
  return {
    active: false,
    direction: 0, // -1 left, +1 right
    chargeSec: 0,
    tier: 0, // 0..3
    hopTimer: 0,
    visualSlipRad: 0, // from the way the cart travels to the way its nose points, + is to the right
    turnRate: 0, // rad/s the cart is travelling round right now, + is to the right
    boosts: [], // { speed, sec, left, fades }
    boostTimer: 0, // seconds until the last of them is over
    boostBonus: 0, // m/s the strongest of them adds this moment
  };
}

function weighBoosts(drift) {
  drift.boostTimer = 0;
  drift.boostBonus = 0;
  for (const { speed, sec, left, fades } of drift.boosts) {
    drift.boostTimer = Math.max(drift.boostTimer, left);
    drift.boostBonus = Math.max(drift.boostBonus, fades ? (speed * left) / sec : speed);
  }
}

// Boosts never add up: the strongest one pushes, and a weaker one that lasts longer takes over from it.
export function applyBoost(drift, sec, speed, { fades = false } = {}) {
  if (!(sec > 0 && speed > 0)) return;
  drift.boosts.push({ speed, sec, left: sec, fades });
  weighBoosts(drift);
}

export function cancelDriftCharge(drift) {
  drift.active = false;
  drift.direction = 0;
  drift.chargeSec = 0;
  drift.tier = 0;
}

function stepBoosts(drift, dt) {
  if (drift.boosts.length === 0) return;
  for (const boost of drift.boosts) boost.left -= dt;
  drift.boosts = drift.boosts.filter(({ left }) => left > 1e-6);
  weighBoosts(drift);
}

function tierFor(chargeSec) {
  return DRIFT.tierTimes.filter((sec) => chargeSec >= sec).length;
}

export function stepDrift(drift, { dt, speed, steerInput, driftHeld, spinning, chargeRateMult = 1.0 }) {
  stepBoosts(drift, dt);
  drift.hopTimer = Math.max(0, drift.hopTimer - dt);

  let releasedTier = 0;
  if (spinning || speed < DRIFT.minSpeed) {
    cancelDriftCharge(drift);
  } else if (driftHeld && !drift.active) {
    if (Math.abs(steerInput) > 0.15) {
      drift.active = true;
      drift.direction = steerInput > 0 ? 1 : -1;
      drift.chargeSec = 0;
      drift.tier = 0;
      drift.hopTimer = DRIFT.hopSec;
    }
  } else if (driftHeld) {
    const isSteeringOut = steerInput * drift.direction < -0.6;
    drift.chargeSec += dt * chargeRateMult * (isSteeringOut ? 0.45 : 1);
    drift.tier = tierFor(drift.chargeSec);
  } else if (drift.active) {
    releasedTier = drift.tier;
    if (releasedTier > 0) applyBoost(drift, DRIFT.boostDurations[releasedTier - 1], DRIFT.boostSpeeds[releasedTier - 1]);
    cancelDriftCharge(drift);
  }

  const wantedSlip = drift.active ? drift.direction * DRIFT.slipRad + steerInput * DRIFT.slipSteerRad : 0;
  const ease = drift.active ? SLIDE_IN_PER_SEC : SNAP_BACK_PER_SEC;
  drift.visualSlipRad += (wantedSlip - drift.visualSlipRad) * Math.min(1, dt * ease);
  return { releasedTier };
}
