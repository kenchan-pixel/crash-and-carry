// Weight-gated EXPRESS shortcut corridor (<= 8 load allowed, > 8 blocked by barrier).

import { EXPRESS_LANE } from './tuning.js';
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

export function evaluateExpressLane(racer, circuit) {
  const lane = circuit.expressLane;
  if (!lane) return { inExpress: false, hitBarrier: false, nearGate: false };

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
    if (portalSafe && best.dist > lane.halfWidth + 0.8) {
      const dx = racer.x - best.cx;
      const dz = racer.z - best.cz;
      const d = Math.hypot(dx, dz) || 1;
      racer.x = best.cx + (dx / d) * (lane.halfWidth + 0.8);
      racer.z = best.cz + (dz / d) * (lane.halfWidth + 0.8);
    }
    return { inExpress: true, hitBarrier: false, nearGate };
  }

  return { inExpress: false, hitBarrier: false, nearGate };
}

export function getExpressWaypoint(racer, circuit) {
  const lane = circuit.expressLane;
  if (!lane) return null;
  const s = racer.trackS;
  const preEntry = circuit.spline.wrapS(lane.startS - 24);
  const inApproach =
    lane.startS > preEntry
      ? s >= preEntry && s <= lane.endS
      : s >= preEntry || s <= lane.endS;

  if (!inApproach) return null;

  const dEntry = Math.hypot(racer.x - lane.entryPos.x, racer.z - lane.entryPos.z);
  const dMid = Math.hypot(racer.x - lane.midPos.x, racer.z - lane.midPos.z);
  if (dEntry > 7 && s < lane.startS + 16) return lane.entryPos;
  if (dMid > 6 && s < (lane.startS + lane.endS) * 0.54) return lane.midPos;
  return lane.exitPos;
}
