// Where things may stand beside the driven aisle: offset edges that follow the lap without folding
// over themselves in tight bends, never cross another stretch of road, and keep the EXPRESS lane open.

import { expressLanesOf } from '../express-lane.js';

function distanceToSegment(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}

export function distanceToExpressLane(circuit, x, z) {
  return expressLanesOf(circuit).reduce(
    (nearest, { entryPos, midPos, exitPos }) =>
      Math.min(nearest, distanceToSegment(x, z, entryPos, midPos), distanceToSegment(x, z, midPos, exitPos)),
    Infinity
  );
}

// One lap of points `offset` metres outside the road edge. `clear` is false where the edge folds
// inside a tight bend, meets another part of the lap, or stands in the EXPRESS lane.
export function traceAisleEdge(circuit, side, offset, count, expressGap = 0) {
  const { spline, totalLength } = circuit;
  const points = [];
  for (let i = 0; i < count; i++) {
    const s = (i / count) * totalLength;
    const f = spline.sampleAtS(s);
    const x = f.x + f.rightX * side * (f.halfWidth + offset);
    const z = f.z + f.rightZ * side * (f.halfWidth + offset);
    let clear = expressGap <= 0 || distanceToExpressLane(circuit, x, z) > expressGap;
    for (let k = 0; clear && k < spline.samples.length; k++) {
      const road = spline.samples[k];
      const reach = road.halfWidth + offset - 0.22;
      if ((x - road.x) ** 2 + (z - road.z) ** 2 < reach * reach) clear = false;
    }
    points.push({ s, x, z, clear, frame: f });
  }
  return points;
}

// Signed curvature in 1/metres: positive bends right, negative bends left.
export function bendAt(spline, s, span = 7) {
  let turn = spline.sampleAtS(s - span).heading - spline.sampleAtS(s + span).heading;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  return turn / (span * 2);
}

// Sharpest bend near s that has `side` on its inside (0 when that side is straight or outside).
export function insideBendNear(spline, s, side, reach = 9) {
  let sharpest = 0;
  for (let ds = -reach; ds <= reach; ds += 3) {
    sharpest = Math.max(sharpest, bendAt(spline, s + ds) * side);
  }
  return sharpest;
}

// +1 when the store's outer wall is on the shopper's right, -1 when it is on the left.
export function outerSideOf(spline) {
  let turn = 0;
  const step = spline.totalLength / 60;
  for (let i = 0; i < 60; i++) turn += bendAt(spline, i * step, step / 2);
  return turn > 0 ? -1 : 1;
}
