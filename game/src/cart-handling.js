// Fixed-timestep shopping-cart kart physics: load-scaled speed/turn, wall bounce,
// EXPRESS lane gating, cart-to-cart bump, and 2-second stuck auto-recovery.

import { CART, DRIFT, EXPRESS_LANE, SURFACE } from './tuning.js';

function isInZoneList(s, zones) {
  if (!zones || !zones.length) return false;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.startS <= z.endS) {
      if (s >= z.startS && s <= z.endS) return true;
    } else if (s >= z.startS || s <= z.endS) {
      return true;
    }
  }
  return false;
}
import { computeLoadPerformance, getBasketLoad } from './cart-load.js';
import { cancelDriftCharge, stepDrift } from './drift-boost.js';
import { beginPostSpinPush, forceSeatImmediately } from './push-start.js';

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function stepCartPhysics(racer, input, circuit, dt, expressCheckFn) {
  const perf = computeLoadPerformance(getBasketLoad(racer.basket));
  const cartMods = racer.cartMods ?? {};
  const onIce = isInZoneList(racer.trackS, circuit.iceZones);
  const onConveyor = isInZoneList(racer.trackS, circuit.conveyorZones);
  const surfaceGrip = onIce ? SURFACE.iceGripFactor : 1.0;
  const effectiveTopSpeed = perf.topSpeed * (cartMods.straightSpeedMult ?? 1);
  const effectiveTurnRate = perf.turnRate * (cartMods.cornerTurnMult ?? 1) * surfaceGrip;
  const prevSpinTimer = racer.spinTimer;
  const spinning = racer.spinTimer > 0;
  const pushing = racer.push && (racer.push.mode === 'pushing' || racer.push.mode === 'vaulting');

  if (pushing) {
    // Stay invulnerable throughout post-spin push-back-on + 1.0s grace after seating
    if (racer.invulnTimer > 0) {
      racer.invulnTimer = Math.max(racer.invulnTimer, 1.0);
    }
  } else if (racer.invulnTimer > 0) {
    racer.invulnTimer = Math.max(0, racer.invulnTimer - dt);
  }
  if (racer.slowTimer > 0) {
    racer.slowTimer = Math.max(0, racer.slowTimer - dt);
    if (racer.slowTimer === 0) racer.slowFactor = 1.0;
  }

  const allowDrift =
    input.drift &&
    !pushing &&
    !(racer.push && racer.push.requireSpaceRelease);

  const driftRes = stepDrift(racer.drift, {
    dt,
    speed: racer.speed,
    steerInput: input.steer,
    driftHeld: allowDrift,
    spinning,
    chargeRateMult: onIce ? SURFACE.iceDriftChargeBonus : 1.0,
  });

  if (spinning) {
    racer.spinTimer = Math.max(0, racer.spinTimer - dt);
    racer.speed = Math.max(0, racer.speed - CART.brakeDecel * 0.55 * dt);
    const totalSpinDur = 0.9 + (cartMods.extraSpinSec ?? 0);
    racer.spinVisualAngle = (1 - racer.spinTimer / Math.max(0.2, totalSpinDur)) * Math.PI * 2;
    if (prevSpinTimer > 0 && racer.spinTimer === 0 && racer.push) {
      beginPostSpinPush(racer.push, racer.gearMods);
      racer.invulnTimer = Math.max(racer.invulnTimer, 1.4);
    }
  } else if (pushing) {
    racer.spinVisualAngle = 0;
    // During push-start/vaulting, speed comes from rhythmic push impulses with gentle roll decay
    racer.speed = Math.max(0, racer.speed - CART.coastDecel * 0.25 * dt);
    const speedFactor = Math.min(1, Math.abs(racer.speed) / 5.0);
    racer.heading = normalizeAngle(
      racer.heading - input.steer * effectiveTurnRate * 0.65 * speedFactor * dt
    );
  } else {
    racer.spinVisualAngle = 0;

    // Target speed caps with load, boost, stumble, and oil/TP/barrier slowdowns
    const activeSlow = racer.slowTimer > 0 ? racer.slowFactor : 1.0;
    const stumbleMult = racer.push && racer.push.stumbleTimer > 0 ? 0.78 : 1.0;
    const driftHold = racer.drift.active ? DRIFT.speedHoldFactor : 1.0;
    const conveyorBonus = onConveyor ? SURFACE.conveyorBoostSpeed : 0;
    const maxForward =
      (effectiveTopSpeed * driftHold + racer.drift.boostBonus + conveyorBonus) * activeSlow * stumbleMult;

    if (input.throttle > 0) {
      const boostAccel = racer.drift.boostTimer > 0 ? 1.55 : 1.0;
      racer.speed += perf.accelRate * boostAccel * input.throttle * dt;
      if (racer.speed > maxForward) {
        racer.speed += (maxForward - racer.speed) * Math.min(1, dt * 6);
      }
    } else if (input.brake > 0) {
      if (racer.speed > 0.5) {
        racer.speed = Math.max(0, racer.speed - CART.brakeDecel * input.brake * dt);
      } else {
        racer.speed = Math.max(
          -CART.reverseMaxSpeed,
          racer.speed - perf.accelRate * 0.7 * input.brake * dt
        );
      }
    } else {
      const sign = Math.sign(racer.speed);
      const nextMag = Math.max(0, Math.abs(racer.speed) - CART.coastDecel * dt);
      racer.speed = sign * nextMag;
    }

    // Steering: responsive at mid/high speed, intentional extra bite during drift
    const speedFactor = Math.min(1, Math.abs(racer.speed) / 4.2);
    const reverseSign = racer.speed < -0.1 ? -1 : 1;
    let effectiveSteer = input.steer;
    if (racer.drift.active) {
      effectiveSteer = racer.drift.direction * DRIFT.baseSteer + input.steer * DRIFT.steerRange;
    }
    const turnMult = racer.drift.active ? DRIFT.turnMultiplier : 1.0;
    racer.heading = normalizeAngle(
      racer.heading - effectiveSteer * effectiveTurnRate * turnMult * speedFactor * reverseSign * dt
    );
  }

  // Advance position along velocity heading (slight drift slip offset for authentic feel)
  const prevX = racer.x;
  const prevZ = racer.z;
  const moveHeading = racer.heading - racer.drift.visualSlipRad * 0.22;
  const vx = Math.sin(moveHeading) * racer.speed;
  const vz = Math.cos(moveHeading) * racer.speed;
  racer.x += vx * dt;
  racer.z += vz * dt;

  // Check EXPRESS lane shortcut corridor before main spline wall clamp
  const expressResult = expressCheckFn
    ? expressCheckFn(racer, circuit, dt)
    : { inExpress: false, hitBarrier: false };

  let wallHit = expressResult.hitBarrier;
  if (expressResult.hitBarrier) {
    racer.slowTimer = Math.max(racer.slowTimer, EXPRESS_LANE.barrierSlowDurationSec);
    racer.slowFactor = Math.min(racer.slowFactor, EXPRESS_LANE.barrierSpeedFactor);
    racer.speed *= EXPRESS_LANE.barrierSpeedFactor;
    cancelDriftCharge(racer.drift);
  }

  const proj = circuit.spline.projectPoint(racer.x, racer.z, racer.trackS);
  const prevS = racer.trackS;
  racer.trackS = proj.s;
  racer.lateralOffset = proj.lateral;

  if (!expressResult.inExpress) {
    const maxLat = proj.frame.halfWidth - CART.radius * 0.85;
    if (Math.abs(proj.lateral) > maxLat) {
      const clampedLat = Math.sign(proj.lateral) * maxLat;
      racer.x = proj.frame.x + proj.frame.rightX * clampedLat;
      racer.z = proj.frame.z + proj.frame.rightZ * clampedLat;
      racer.lateralOffset = clampedLat;
      // Slide along the shelf: lose speed only for the part of the motion that ran into it,
      // then turn the nose along the aisle and a touch off the shelf so the cart rolls free.
      const wallSide = Math.sign(proj.lateral);
      const along = Math.cos(racer.heading - proj.frame.heading) >= 0 ? 0 : Math.PI;
      const intoWall = -Math.sin(racer.heading - proj.frame.heading) * wallSide * Math.sign(racer.speed || 1);
      if (intoWall > 0) {
        if (!racer.touchingWall) racer.speed *= 1 - CART.wallImpactLoss * intoWall;
        const freeHeading = proj.frame.heading + along + wallSide * CART.wallBounceRad * (along ? -1 : 1);
        racer.heading = normalizeAngle(racer.heading + normalizeAngle(freeHeading - racer.heading) * 0.4);
        if (intoWall > CART.wallHardHit) cancelDriftCharge(racer.drift);
      }
      racer.speed -= Math.sign(racer.speed) * Math.min(Math.abs(racer.speed), CART.wallScrapeDecel * dt);
      wallHit = !racer.touchingWall;
      racer.touchingWall = true;
    } else if (Math.abs(proj.lateral) < maxLat - 0.25) {
      racer.touchingWall = false;
    }
  }

  // Track forward progress & lap validation
  const ds = circuit.spline.signedDeltaS(prevS, racer.trackS);
  racer.totalProgress += ds;

  // Auto-recover if cart is stuck (measured by actual world displacement) for 2 seconds
  const actualSpeed = Math.hypot(racer.x - prevX, racer.z - prevZ) / Math.max(1e-4, dt);
  if (!spinning && input.throttle > 0.2 && actualSpeed < CART.stuckSpeedThreshold) {
    racer.stuckTimer += dt;
    if (racer.stuckTimer >= CART.stuckResetSec) {
      racer.stuckTimer = 0;
      racer.unstickCount = (racer.unstickCount ?? 0) + 1;
      const safe = circuit.spline.sampleAtS(racer.trackS);
      racer.x = safe.x;
      racer.z = safe.z;
      racer.heading = safe.heading;
      racer.speed = 6.0;
      if (racer.push) forceSeatImmediately(racer.push);
      cancelDriftCharge(racer.drift);
    }
  } else {
    racer.stuckTimer = 0;
  }

  return {
    wallHit,
    releasedTier: driftRes.releasedTier,
    inExpress: expressResult.inExpress,
    hitBarrier: expressResult.hitBarrier,
    onIce,
    onConveyor,
    perf,
  };
}

export function resolveCartToCartBumps(racers) {
  const bumps = [];
  const minSep = CART.cartBumpSeparation;
  const minSepSq = minSep * minSep;

  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      // Carts past the checkout are parked/coasting and untouchable
      if (a.finished || b.finished) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 1e-6 && d2 < minSepSq) {
        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minSep - dist) * 0.52;
        // Heavier cart gets pushed slightly less
        const loadA = 10 + getBasketLoad(a.basket);
        const loadB = 10 + getBasketLoad(b.basket);
        const total = loadA + loadB;
        const shareA = loadB / total;
        const shareB = loadA / total;

        a.x -= nx * overlap * shareA * 2;
        a.z -= nz * overlap * shareA * 2;
        b.x += nx * overlap * shareB * 2;
        b.z += nz * overlap * shareB * 2;
        bumps.push({ a: a.id, b: b.id, x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 });
      }
    }
  }
  return bumps;
}
