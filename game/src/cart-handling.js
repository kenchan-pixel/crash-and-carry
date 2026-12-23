// How a cart moves in one tick: speed by load, steering by speed, the arc of a drift, boosts, shelves,
// the EXPRESS gate, carts leaning on each other, and a way out for a cart that got stuck.
// racer.heading is the way the cart TRAVELS. In a drift the nose points elsewhere, see drift-boost.js.

import { CART, DRIFT, EXPRESS_LANE, RAM, SLIPSTREAM, SPIN_AND_DROP, SURFACE } from './tuning.js';
import { computeLoadPerformance, computeTurnRate, getBasketLoad } from './cart-load.js';
import { cancelDriftCharge, stepDrift } from './drift-boost.js';
import { endJump } from './ramp-jump.js';
import { isInZone, slideOnIce } from './floor-zones.js';
import { tuneUpOf } from './lap-tune-up.js';
import { beginPostSpinPush, forceSeatImmediately } from './push-start.js';

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// What a ram does to the cart it hit: a sideways shove that fades and a wobble, never a spin.
function rideOutShove(racer, dt) {
  if (racer.ramRest > 0) racer.ramRest = Math.max(0, racer.ramRest - dt);
  if (racer.wobbleTimer > 0) racer.wobbleTimer = Math.max(0, racer.wobbleTimer - dt);
  if (!racer.shoveX && !racer.shoveZ) return;
  racer.x += racer.shoveX * dt;
  racer.z += racer.shoveZ * dt;
  const left = Math.hypot(racer.shoveX, racer.shoveZ) < 0.3 ? 0 : Math.exp(-RAM.shoveFadePerSec * dt);
  racer.shoveX *= left;
  racer.shoveZ *= left;
}

// A boost pushes off harder the stronger it is; a fading one ends as a plain push of the pedals.
function pushRateOf(accelRate, boostBonus) {
  return accelRate + Math.max(0, DRIFT.boostKick - accelRate) * Math.min(1, boostBonus / DRIFT.boostSpeeds[0]);
}

const finiteOrZero = (v) => (Number.isFinite(v) ? v : 0);

export function stepCartPhysics(racer, input = {}, circuit, dt, expressCheckFn) {
  const throttle = finiteOrZero(input.throttle);
  const brake = finiteOrZero(input.brake);
  const steer = finiteOrZero(input.steer);
  const cartMods = racer.cartMods ?? {};
  const perf = computeLoadPerformance(getBasketLoad(racer.basket) * (cartMods.weightShare ?? 1));
  const onIce = isInZone(racer, circuit.iceZones, circuit.totalLength);
  const onConveyor = isInZone(racer, circuit.conveyorZones, circuit.totalLength);
  const surfaceGrip = onIce ? SURFACE.iceGripFactor : 1.0;
  const effectiveTopSpeed = perf.topSpeed * (racer.gearMods?.topSpeedMult ?? 1) * tuneUpOf(racer.lap) * (racer.pace ?? 1);
  const grip = perf.grip * (cartMods.cornerTurnMult ?? 1) * surfaceGrip;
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
    !(racer.height > 0) &&
    !(racer.push && racer.push.requireSpaceRelease);

  const driftRes = stepDrift(racer.drift, {
    dt,
    speed: racer.speed,
    steerInput: steer,
    driftHeld: allowDrift,
    spinning,
    chargeRateMult: (cartMods.driftChargeMult ?? 1) * (onIce ? SURFACE.iceDriftChargeBonus : 1),
  });

  if (spinning) {
    racer.spinTimer = Math.max(0, racer.spinTimer - dt);
    racer.speed = Math.max(0, racer.speed - CART.brakeDecel * 0.55 * dt);
    racer.spinVisualAngle = (1 - racer.spinTimer / (cartMods.spinSec ?? SPIN_AND_DROP.spinDurationSec)) * Math.PI * 2;
    if (prevSpinTimer > 0 && racer.spinTimer === 0 && racer.push) {
      beginPostSpinPush(racer.push);
      racer.invulnTimer = Math.max(racer.invulnTimer, 1.4);
    }
  } else if (pushing) {
    racer.spinVisualAngle = 0;
    // On foot the speed comes from push-start.js
    const speedFactor = Math.min(1, Math.abs(racer.speed) / 5.0);
    racer.drift.turnRate = steer * computeTurnRate(racer.speed, grip) * 0.65 * speedFactor;
    racer.heading = normalizeAngle(racer.heading - racer.drift.turnRate * dt);
  } else {
    racer.spinVisualAngle = 0;

    const activeSlow = racer.slowTimer > 0 ? racer.slowFactor : 1.0;
    const { boostBonus } = racer.drift;
    const pull = (onConveyor ? SURFACE.conveyorBoostSpeed : 0) + (racer.slipstream ?? 0) * SLIPSTREAM.speed;
    const maxForward = (effectiveTopSpeed + boostBonus + pull) * activeSlow;

    if (throttle > 0 || (boostBonus > 0 && !(brake > 0))) {
      if (racer.speed <= maxForward) {
        racer.speed = Math.min(maxForward, racer.speed + pushRateOf(perf.accelRate * throttle, boostBonus) * dt);
      } else {
        const ease = activeSlow < 1 ? CART.slowedEase : CART.overspeedEase;
        racer.speed += (maxForward - racer.speed) * Math.min(1, dt * ease);
      }
    } else if (brake > 0) {
      if (racer.speed > 0.5) {
        racer.speed = Math.max(0, racer.speed - CART.brakeDecel * brake * dt);
      } else {
        racer.speed = Math.max(
          -CART.reverseMaxSpeed,
          racer.speed - perf.accelRate * 0.7 * brake * dt
        );
      }
    } else {
      const sign = Math.sign(racer.speed);
      const nextMag = Math.max(0, Math.abs(racer.speed) - CART.coastDecel * dt);
      racer.speed = sign * nextMag;
    }

    const { drift } = racer;
    if (drift.active) {
      drift.turnRate = (drift.direction * DRIFT.turnRate + steer * DRIFT.steerRange) * grip;
    } else {
      const speedFactor = Math.min(1, Math.abs(racer.speed) / 4.2);
      const reverseSign = racer.speed < -0.1 ? -1 : 1;
      drift.turnRate = steer * computeTurnRate(racer.speed, grip) * speedFactor * reverseSign;
    }
    racer.heading = normalizeAngle(racer.heading - drift.turnRate * dt);
  }

  const prevX = racer.x;
  const prevZ = racer.z;
  const moveHeading = slideOnIce(racer, onIce, racer.heading, dt);
  const vx = Math.sin(moveHeading) * racer.speed;
  const vz = Math.cos(moveHeading) * racer.speed;
  racer.x += vx * dt;
  racer.z += vz * dt;
  rideOutShove(racer, dt);

  // Check EXPRESS lane shortcut corridor before main spline wall clamp
  const expressResult = expressCheckFn
    ? expressCheckFn(racer, circuit, dt, input)
    : { inExpress: false, hitBarrier: false };

  // A cart that keeps leaning on the barrier has bumped into it once
  const hitBarrier = expressResult.hitBarrier && !racer.touchingWall;
  let wallHit = hitBarrier;
  if (expressResult.hitBarrier) {
    racer.slowTimer = Math.max(racer.slowTimer, EXPRESS_LANE.barrierSlowDurationSec);
    racer.slowFactor = Math.min(racer.slowFactor, EXPRESS_LANE.barrierSpeedFactor);
    racer.speed *= EXPRESS_LANE.barrierSpeedFactor;
    cancelDriftCharge(racer.drift);
    racer.touchingWall = true;
  }

  const proj = circuit.spline.projectPoint(racer.x, racer.z, racer.trackS);
  const prevS = racer.trackS;
  racer.trackS = proj.s;
  racer.lateralOffset = proj.lateral;

  if (!expressResult.inExpress) {
    const maxLat = proj.frame.halfWidth - CART.radius * 0.85;
    if (Math.abs(proj.lateral) > maxLat) {
      const clampedLat = Math.sign(proj.lateral) * maxLat;
      // Wherever the cart came from, it glides back beside the shelf and never snaps there
      const [backX, backZ] = [proj.frame.x + proj.frame.rightX * clampedLat - racer.x, proj.frame.z + proj.frame.rightZ * clampedLat - racer.z];
      const share = Math.min(1, CART.wallPushPerTick / Math.max(1e-6, Math.hypot(backX, backZ)));
      racer.x += backX * share;
      racer.z += backZ * share;
      racer.lateralOffset = proj.lateral + (clampedLat - proj.lateral) * share;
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
      endJump(racer);
      cancelDriftCharge(racer.drift);
    }
  } else {
    racer.stuckTimer = 0;
  }

  return {
    wallHit,
    releasedTier: driftRes.releasedTier,
    inExpress: expressResult.inExpress,
    hitBarrier,
    jump: expressResult.jump ?? null,
    smashed: expressResult.smashed ?? null,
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
      if (Math.abs(a.height - b.height) > 1) continue; // one flies over the other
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
        bumps.push({ a, b, nx, nz });
      }
    }
  }
  return bumps;
}
