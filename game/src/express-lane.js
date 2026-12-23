// The EXPRESS lanes: short cuts for carts with a load of 8 or less. A barrier stops anyone heavier, and behind
// it the lane jumps over the stock, see ramp-jump.js. A cart heavy and fast enough smashes gate, ramp and stock
// out of the way, see smashed-gate.js: from then on the lane is a flat road for any load.

import { CART, EXPRESS_LANE, RAMP, SMASH } from './physics-tuning.js';
import { canSmash, hasTheWeight, isSmashed, smashGate } from './smashed-gate.js';
import { getBasketLoad } from './cart-load.js';
import { applyBoost } from './drift-boost.js';
import { endJump, placeInLane, rampOf, stepJump } from './ramp-jump.js';

// Most tracks have one EXPRESS lane, a few have two.
export function expressLanesOf(circuit) {
  return circuit.expressLanes ?? (circuit.expressLane ? [circuit.expressLane] : []);
}

export function evaluateExpressLane(racer, circuit, dt = 1 / 60, input = {}, smashes = null) {
  const isOnRoad = Math.abs(racer.lateralOffset) < circuit.spline.sampleAtS(racer.trackS).halfWidth - CART.radius;
  let result = { inExpress: false, hitBarrier: false };
  for (const lane of expressLanesOf(circuit)) {
    result = evaluateLane(racer, lane, isOnRoad, dt, input, smashes);
    if (result.inExpress || result.hitBarrier) break;
  }
  if (!result.inExpress) leaveLane(racer);
  return result;
}

function leaveLane(racer) {
  racer.laneTaken = null;
  racer.laneAlong = null;
  if (racer.height > 0 || racer.isFlying) endJump(racer);
}

// Leaning on the guide turns the nose along the lane, as a shelf does, instead of holding the cart where it is.
const GUIDE_TURN = 0.2; // share of the way per tick
const GUIDE_PUSH = 0.2; // metres per tick
const BARRIER_PUSH = 0.8;
const LANE_REACH = 4.2; // metres beside the lane that still count as in it

function turnAlongLane(racer, heading) {
  const off = heading - racer.heading;
  racer.heading += Math.atan2(Math.sin(off), Math.cos(off)) * GUIDE_TURN;
}

// The dropped barrier holds the cart where it touched and shoves it back out towards the road.
function bounceOffGate(racer, { gatePos }, reach) {
  const [backX, backZ] = [-Math.sin(gatePos.heading), -Math.cos(gatePos.heading)];
  const inside = reach - ((racer.x - gatePos.x) * backX + (racer.z - gatePos.z) * backZ);
  const push = Math.max(0, Math.min(BARRIER_PUSH, inside));
  racer.x += backX * push;
  racer.z += backZ * push;
  racer.shoveX = backX * EXPRESS_LANE.barrierShove;
  racer.shoveZ = backZ * EXPRESS_LANE.barrierShove;
}

function evaluateLane(racer, lane, isOnRoad, dt, input, smashes) {
  const load = getBasketLoad(racer.basket);
  const wasTaken = racer.laneTaken === lane;
  const gateReach = lane.halfWidth + 0.9;
  const gateDist = Math.hypot(racer.x - lane.gatePos.x, racer.z - lane.gatePos.z);
  const isFlat = isSmashed(smashes, lane) && !(racer.height > 0); // whoever is in the air still comes down
  const isTooHeavy = load > EXPRESS_LANE.maxLoad && !wasTaken && !isFlat;
  // Whoever has left the road for it at full tilt takes the whole gate along, posts and all
  const smashReach = gateReach + (isOnRoad ? 0 : SMASH.sideReach);
  if (isTooHeavy && smashes && gateDist < smashReach && canSmash(racer, lane, load)) {
    smashGate(smashes, racer, lane);
    racer.laneTaken = lane;
    return { inExpress: true, hitBarrier: false, smashed: lane };
  }
  if (gateDist < gateReach && isTooHeavy) {
    bounceOffGate(racer, lane, gateReach);
    return { inExpress: false, hitBarrier: true };
  }

  const place = placeInLane(lane, racer.x, racer.z);
  const isBeside = place.share > -0.15 && place.share < 1.15 && place.off <= lane.halfWidth + LANE_REACH;
  // Whoever is through the gate stays in the lane, whatever lands in the basket on the way
  const hasRunUp = isTooHeavy && smashes && place.along < rampOf(lane).gateAt && hasTheWeight(racer, load);
  if (!isBeside || (isTooHeavy && !hasRunUp)) return { inExpress: false, hitBarrier: false };

  // Guide light carts along the short cut without snagging them at its mouths or on the road beside it
  const ramp = rampOf(lane);
  const isAtJump = !isFlat && wasTaken && place.along > ramp.gateAt && place.along < ramp.landAt;
  const over = place.off - (isAtJump ? RAMP.sideRoom : lane.halfWidth + 0.8);
  if (over > 0 && (isAtJump || (place.share > 0.14 && place.share < 0.86 && !isOnRoad))) {
    const push = Math.min(over, GUIDE_PUSH) / place.off;
    racer.x += (place.middleX - racer.x) * push;
    racer.z += (place.middleZ - racer.z) * push;
    turnAlongLane(racer, place.heading);
  }

  if (isFlat) {
    if (place.along > ramp.gateAt && !isOnRoad) racer.laneTaken = lane;
    return { inExpress: true, hitBarrier: false, jump: stepLanePad(racer, ramp, place.along) };
  }
  const isAtGate = place.along > ramp.gateAt && place.along < ramp.lipAt && place.off < lane.halfWidth + 1.5;
  if (!wasTaken && isAtGate) racer.laneTaken = lane;
  const isOverPile = place.along > ramp.lipAt && place.along < ramp.landAt;
  if (isOverPile && !racer.isFlying && place.along > ramp.lipAt + 2) {
    // Nobody climbs the pile from the landing side
    if (!isOnRoad) pushOutOfPile(racer, place);
    return { inExpress: true, hitBarrier: false };
  }
  if (racer.laneTaken !== lane) return { inExpress: true, hitBarrier: false };
  if (place.along > ramp.footAt && place.along < ramp.landAt) turnAlongLane(racer, place.heading);
  const jump = stepJump(racer, ramp, place.along, Boolean(input.hopTap), dt);
  return { inExpress: true, hitBarrier: false, jump };
}

// Arrows light up where the jump used to land: the open road pays for the loads that could never fly.
function stepLanePad(racer, ramp, along) {
  const before = racer.laneAlong ?? along;
  racer.laneAlong = along;
  if (racer.laneTaken === null || !(before < ramp.landAt && along >= ramp.landAt)) return null;
  applyBoost(racer.drift, SMASH.padSec, SMASH.padSpeed);
  return { type: 'boost-pad' };
}

function pushOutOfPile(racer, { heading }) {
  racer.x += Math.sin(heading) * BARRIER_PUSH;
  racer.z += Math.cos(heading) * BARRIER_PUSH;
  racer.speed *= 0.8;
}

// Wrap-aware position of s relative to the lane start: negative while approaching,
// 0..span while inside the shortcut window, > span once past the exit.
export function getExpressProgress(s, lane, spline) {
  const span = spline.wrapS(lane.endS - lane.startS);
  const rel = spline.wrapS(s - lane.startS);
  // Map the far half of the loop to "approaching" (negative) so 24 m before entry reads as -24
  const signedRel = rel > span + (spline.totalLength - span) * 0.5 ? rel - spline.totalLength : rel;
  return { rel: signedRel, span };
}

export function getExpressMidpointS(lane, spline) {
  return spline.wrapS(lane.startS + spline.wrapS(lane.endS - lane.startS) * 0.54);
}

const LINES_UP_BEFORE = 40; // metres

// Waypoint stages only ever advance (entry -> mid -> exit) while a racer is inside the
// shortcut window, so a rival can never turn back toward an earlier waypoint and loop.
export function getExpressWaypoint(racer, circuit, mayTake = () => true) {
  for (const lane of expressLanesOf(circuit)) {
    if (!mayTake(lane)) continue;
    const { rel, span } = getExpressProgress(racer.trackS, lane, circuit.spline);
    if (rel >= -LINES_UP_BEFORE && rel <= span) return nextWaypoint(racer, lane, rel, span);
  }
  racer.expressStage = 0;
  return null;
}

function nextWaypoint(racer, lane, rel, span) {
  let stage = racer.expressStage ?? 0;
  const dEntry = Math.hypot(racer.x - lane.entryPos.x, racer.z - lane.entryPos.z);
  const dMid = Math.hypot(racer.x - lane.midPos.x, racer.z - lane.midPos.z);
  if (stage === 0 && (dEntry <= 7 || rel >= 16)) stage = 1;
  if (stage === 1 && (dMid <= 6 || rel >= span * 0.54)) stage = 2;
  racer.expressStage = stage;
  if (stage === 0) return lane.entryPos;
  if (stage === 1) return lane.midPos;
  return lane.exitPos;
}
