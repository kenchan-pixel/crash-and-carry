// Turns "I want to go there" into wheel, brake and drift keys. Rivals and the scripted shopper of the replays
// share these hands: hold a drift through a sharp bend, lift before one that is too tight, let go when it opens.

import { computeLoadPerformance, computeTurnRate, getBasketLoad } from './cart-load.js';
import { racingLineOf } from './racing-line.js';
import { CART, DRIFT } from './tuning.js';

const DRIFT_WORTH_TURNING = 0.62; // radians of bend within the next second or so
const TRUST = 0.94; // share of the possible turn rate a driver plans with

const clampUnit = (v) => Math.max(-1, Math.min(1, v));
const wrapAngle = (rad) => Math.atan2(Math.sin(rad), Math.cos(rad));

// The fastest a cart can take a bend of `bend` radians per metre with its wheels, and in a drift.
function gripSpeed(bend, grip) {
  const slope = (CART.slowTurnRate - CART.fastTurnRate) / (CART.baseTopSpeed - CART.fullBiteSpeed);
  return ((CART.slowTurnRate + slope * CART.fullBiteSpeed) * grip) / (bend + slope * grip);
}

function driftSpeed(bend, grip) {
  return ((DRIFT.turnRate + DRIFT.steerRange) * grip) / Math.max(1e-4, bend);
}

// A boost is wasted in a bend: is the way ahead straight enough to press the bottle now?
export function isBoostTime({ drift, speed, trackS, push }, circuit) {
  if (drift.active || drift.boostBonus > 0 || speed < 14 || push.mode !== 'seated') return false;
  const line = racingLineOf(circuit.spline);
  return [20, 40, 60].every((ahead) => Math.abs(line.turnBetween(trackS, 0, ahead)) < 0.45);
}

// The next boost strip a cart can swing over to without a jerk, as { ahead, side }.
export function findStripAhead({ trackS, lateralOffset }, { boostPads, spline }, reach = 40) {
  for (const { s, lateral } of boostPads) {
    const ahead = spline.signedDeltaS(trackS, s);
    if (ahead > 2 && ahead < reach && Math.abs(lateral - lateralOffset) < 1.2 + ahead * 0.22) return { ahead, side: lateral };
  }
  return null;
}

// Steers clear of oil and flour that lies where the cart is heading. `side` is where it wants to be.
export function dodgeSlicks({ trackS, lateralOffset }, side, { itemWorld, circuit: { spline } }) {
  for (const { s, lateral, radius } of itemWorld.slicks) {
    const ahead = spline.signedDeltaS(trackS, s);
    const room = radius + 1.5;
    if (ahead < 1 || ahead > 26 || (Math.abs(lateral - side) > room && Math.abs(lateral - lateralOffset) > room)) continue;
    const { halfWidth } = spline.sampleAtS(s);
    const wayOut = lateralOffset >= lateral ? 1 : -1;
    const isShut = Math.abs(lateral + wayOut * room) > halfWidth - 1.6;
    return lateral + (isShut ? -wayOut : wayOut) * (room + 0.4);
  }
  return side;
}

export function createDriverHands() {
  return { drifting: 0 }; // the way the hands hold a drift now, + is right
}

// `drifts` is how keen the driver is: 0 never, 1 whenever a bend is worth it.
export function driveToward(target, racer, circuit, hands, { drifts = 1, throttle = 1 } = {}) {
  const line = racingLineOf(circuit.spline);
  const { speed, trackS } = racer;
  const { grip } = computeLoadPerformance(getBasketLoad(racer.basket));
  const dx = target.x - racer.x;
  const dz = target.z - racer.z;
  const aim = -wrapAngle(Math.atan2(dx, dz) - racer.heading); // + is to the right
  const pace = Math.max(6, Math.abs(speed));
  // The circle that passes through the target, as a turn rate
  const wanted = (2 * pace * Math.sin(Math.max(-1.57, Math.min(1.57, aim)))) / Math.max(4, Math.hypot(dx, dz));
  const bite = computeTurnRate(speed, grip);

  const mayDrift = drifts > 0 && speed > DRIFT.minSpeed + 4 && racer.spinTimer <= 0;
  const bendAhead = line.turnBetween(trackS, 2, 4 + speed * 0.95);
  if (!hands.drifting && mayDrift && !target.isExpress && Math.abs(bendAhead) > DRIFT_WORTH_TURNING / drifts) {
    const side = Math.sign(bendAhead);
    if (wanted * side > bite * 0.35) hands.drifting = side;
  }
  if (hands.drifting) {
    const { tier } = racer.drift;
    const inward = wanted * hands.drifting;
    const bendLeft = line.turnBetween(trackS, 0, speed * 0.55) * hands.drifting;
    const isBendOver = inward < 0.45 || bendLeft < 0.15;
    if (!mayDrift || target.isExpress || inward < -0.1 || (isBendOver && tier > 0) || (tier === 3 && bendLeft < 0.45)) hands.drifting = 0;
  }

  const drift = hands.drifting !== 0;
  const steer = racer.drift.active && drift
    ? clampUnit((wanted / grip - hands.drifting * DRIFT.turnRate) / DRIFT.steerRange)
    : drift ? hands.drifting * Math.max(0.3, Math.abs(clampUnit(wanted / bite))) : clampUnit(wanted / bite);

  const speedFor = drifts > 0 ? driftSpeed : gripSpeed;
  const limit = line.topSpeedInto(trackS, (bend) => speedFor(bend, grip) * TRUST, CART.brakeDecel * 0.6);
  const tooFast = speed - limit;
  const isPushed = racer.drift.boostBonus > 0; // a boost pushes on until the brake is on
  return { throttle: tooFast > 0 ? 0 : throttle, brake: tooFast > (isPushed ? 0 : 2) ? 1 : 0, steer, drift };
}
