// 3-tier intentional drift charging and release boost logic.

import { DRIFT } from './tuning.js';

export function createDriftState() {
  return {
    active: false,
    direction: 0, // -1 left, +1 right
    chargeSec: 0,
    tier: 0, // 0..3
    visualSlipRad: 0,
    boostTimer: 0,
    boostBonus: 0,
    lastReleaseTier: 0,
  };
}

export function applyBoost(drift, durationSec, bonusSpeed = DRIFT.boostSpeedBonus) {
  // Overlapping boosts take the longer remaining duration (design rule).
  if (durationSec > drift.boostTimer) {
    drift.boostTimer = durationSec;
  }
  drift.boostBonus = Math.max(drift.boostBonus, bonusSpeed);
}

export function cancelDriftCharge(drift) {
  drift.active = false;
  drift.direction = 0;
  drift.chargeSec = 0;
  drift.tier = 0;
}

export function stepDrift(drift, { dt, speed, steerInput, driftHeld, spinning, chargeRateMult = 1.0 }) {
  drift.lastReleaseTier = 0;

  if (drift.boostTimer > 0) {
    drift.boostTimer = Math.max(0, drift.boostTimer - dt);
    if (drift.boostTimer === 0) drift.boostBonus = 0;
  }

  if (spinning || speed < DRIFT.minSpeed) {
    cancelDriftCharge(drift);
    drift.visualSlipRad += (0 - drift.visualSlipRad) * Math.min(1, dt * 10);
    return { releasedTier: 0 };
  }

  let releasedTier = 0;

  if (driftHeld) {
    if (!drift.active) {
      if (Math.abs(steerInput) > 0.15) {
        drift.active = true;
        drift.direction = steerInput > 0 ? 1 : -1;
        drift.chargeSec = 0;
        drift.tier = 0;
      }
    } else {
      const steerMatch = steerInput * drift.direction > -0.6 ? 1.0 : 0.45;
      drift.chargeSec += dt * steerMatch * chargeRateMult;
      let newTier = 0;
      for (let i = 0; i < DRIFT.tierTimes.length; i++) {
        if (drift.chargeSec >= DRIFT.tierTimes[i]) newTier = i + 1;
      }
      drift.tier = newTier;
    }
  } else if (drift.active) {
    if (drift.tier > 0) {
      releasedTier = drift.tier;
      drift.lastReleaseTier = releasedTier;
      const boostDur = DRIFT.boostDurations[releasedTier - 1];
      applyBoost(drift, boostDur, DRIFT.boostSpeedBonus);
    }
    cancelDriftCharge(drift);
  }

  const targetSlip = drift.active ? drift.direction * DRIFT.visualSlipAngleRad : 0;
  drift.visualSlipRad += (targetSlip - drift.visualSlipRad) * Math.min(1, dt * 11);

  return { releasedTier };
}
