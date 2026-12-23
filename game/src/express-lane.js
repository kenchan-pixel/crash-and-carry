// Weight-gated EXPRESS shortcut corridor (<= 8 load allowed, > 8 blocked by barrier).

import { CART, EXPRESS_LANE } from './physics-tuning.js';
import { getBasketLoad } from './cart-load.js';

function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz || 1;
  const rawT = ((px - ax) * abx + (pz - az) * abz) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return { dist: Math.hypot(dx, dz), cx, cz, t, rawT };
}

// Most tracks have one EXPRESS lane, a few have two.
export function expressLanesOf(circuit) {
  return circuit.expressLanes ?? (circuit.expressLane ? [circuit.expressLane] : []);
}

export function evaluateExpressLane(racer, circuit) {
  let result = { inExpress: false, hitBarrier: false, nearGate: false };
  for (const lane of expressLanesOf(circuit)) {
    result = evaluateLane(racer, lane, circuit);
    if (result.inExpress || result.hitBarrier) break;
  }
  return result;
}

// Where a lane leaves the road at a slant, its guide would pin carts that only want to drive past.
function isStillOnRoad(racer, { spline, driversReadTheSigns }) {
  if (!driversReadTheSigns) return false;
  return Math.abs(racer.lateralOffset) < spline.sampleAtS(racer.trackS).halfWidth - CART.radius;
}

// Leaning on the guide turns the nose along the lane, as a shelf does, instead of holding the cart where it is.
const GUIDE_TURN = 0.2; // share of the way per tick

function turnAlongLane(racer, from, to) {
  const off = Math.atan2(to.x - from.x, to.z - from.z) - racer.heading;
  racer.heading += Math.atan2(Math.sin(off), Math.cos(off)) * GUIDE_TURN;
}

function evaluateLane(racer, lane, circuit) {
  const seg1 = distToSegment(
    racer.x,
    racer.z,
    lane.entryPos.x,
    lane.entryPos.z,
    lane.midPos.x,
    lane.midPos.z
  );
  const seg2 = distToSegment(
    racer.x,
    racer.z,
    lane.midPos.x,
    lane.midPos.z,
    lane.exitPos.x,
    lane.exitPos.z
  );

  // Only treat racer as inside EXPRESS when actually within the interior span of seg1 or seg2
  const inSpan1 = seg1.rawT > -0.15 && seg1.rawT < 1.15;
  const inSpan2 = seg2.rawT > -0.15 && seg2.rawT < 1.15;
  const best = seg1.dist <= seg2.dist ? seg1 : seg2;
  const inSpan = seg1.dist <= seg2.dist ? inSpan1 : inSpan2;

  const corridorRadius = lane.halfWidth + 4.2;
  const load = getBasketLoad(racer.basket);

  const gateDist = Math.hypot(racer.x - lane.gatePos.x, racer.z - lane.gatePos.z);
  const nearGate = gateDist < 16;

  // Overweight cart hitting the dropped EXPRESS barrier
  if (gateDist < lane.halfWidth + 0.9 && load > EXPRESS_LANE.maxLoad) {
    // Bounce softly back toward the main track outside the gate
    const outX = lane.entryPos.x - lane.midPos.x;
    const outZ = lane.entryPos.z - lane.midPos.z;
    const outLen = Math.hypot(outX, outZ) || 1;
    racer.x = lane.gatePos.x + (outX / outLen) * 3.8;
    racer.z = lane.gatePos.z + (outZ / outLen) * 3.8;
    return { inExpress: false, hitBarrier: true, nearGate: true };
  }

  if (inSpan && best.dist <= corridorRadius && load <= EXPRESS_LANE.maxLoad) {
    // Softly guide lightweight carts along the shortcut without snagging entry/exit portals
    const portalSafe = best.rawT > 0.14 && best.rawT < 0.86;
    if (portalSafe && best.dist > lane.halfWidth + 0.8 && !isStillOnRoad(racer, circuit)) {
      const dx = racer.x - best.cx;
      const dz = racer.z - best.cz;
      const d = Math.hypot(dx, dz) || 1;
      racer.x = best.cx + (dx / d) * (lane.halfWidth + 0.8);
      racer.z = best.cz + (dz / d) * (lane.halfWidth + 0.8);
      if (circuit.driversReadTheSigns) {
        if (best === seg1) turnAlongLane(racer, lane.entryPos, lane.midPos);
        else turnAlongLane(racer, lane.midPos, lane.exitPos);
      }
    }
    return { inExpress: true, hitBarrier: false, nearGate };
  }

  return { inExpress: false, hitBarrier: false, nearGate };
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

// Waypoint stages only ever advance (entry -> mid -> exit) while a racer is inside the
// shortcut window, so a rival can never turn back toward an earlier waypoint and loop.
export function getExpressWaypoint(racer, circuit) {
  for (const lane of expressLanesOf(circuit)) {
    const { rel, span } = getExpressProgress(racer.trackS, lane, circuit.spline);
    if (rel >= -24 && rel <= span) return nextWaypoint(racer, lane, rel, span);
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
