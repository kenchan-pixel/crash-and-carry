// Turns a finished circuit round: the same shop floor, goods, hazards and EXPRESS lanes, driven the other way.
// The checkout line stays where it is, and what was on the shopper's left is now on the right.

import { expressLanesOf } from '../express-lane.js';
import { createTrackSpline } from '../track-spline.js';
import { departmentOf } from './departments.js';
import { layOutGrid } from './track-factory.js';

// The first four tracks are wide enough to be redrawn from a few points. Tighter ones bring their own grain.
const COARSE_GRAIN = { points: 18, samplesPerPoint: 30 };

// Entry and exit change places, and the gate moves to the new entry.
function reverseLane(lane, spline, mapS) {
  const entry = spline.projectPoint(lane.exitPos.x, lane.exitPos.z, mapS(lane.endS));
  const exit = spline.projectPoint(lane.entryPos.x, lane.entryPos.z, mapS(lane.startS));
  const { midPos, gateAt = 0.35, halfWidth } = lane;
  const entryPos = { ...entry.frame, x: lane.exitPos.x, z: lane.exitPos.z, lateralOffset: entry.lateral };
  const exitPos = { ...exit.frame, x: lane.entryPos.x, z: lane.entryPos.z, lateralOffset: exit.lateral };
  const gatePos = {
    x: entryPos.x + (midPos.x - entryPos.x) * gateAt,
    z: entryPos.z + (midPos.z - entryPos.z) * gateAt,
    heading: Math.atan2(midPos.x - entryPos.x, midPos.z - entryPos.z),
  };
  const chord = Math.hypot(midPos.x - entryPos.x, midPos.z - entryPos.z) + Math.hypot(exitPos.x - midPos.x, exitPos.z - midPos.z);
  const savedMeters = Math.round(spline.wrapS(exit.s - entry.s) - chord);
  return { startS: entry.s, endS: exit.s, entryPos, midPos: { x: midPos.x, z: midPos.z }, exitPos, gatePos, gateAt, halfWidth, savedMeters };
}

export function reverseCircuit(base) {
  const baseL = base.totalLength;
  const { points: controlCount, samplesPerPoint } = base.splineGrain ?? COARSE_GRAIN;
  const revControlPoints = [];
  for (let i = 0; i < controlCount; i++) {
    // Walk backwards from s=0 so finish arch stays at s=0 and racers head opposite direction
    const srcS = base.spline.wrapS(baseL - (i / controlCount) * baseL);
    const f = base.spline.sampleAtS(srcS);
    revControlPoints.push({ x: f.x, y: f.y ?? 0, z: f.z, w: f.halfWidth });
  }

  const spline = createTrackSpline(revControlPoints, samplesPerPoint, { folded: Boolean(base.splineGrain) });
  const L = spline.totalLength;
  const mapS = (oldS) => spline.wrapS(L - (oldS / baseL) * L);

  const expressLanes = expressLanesOf(base).map((lane) => reverseLane(lane, spline, mapS)).reverse();

  // Remap named corners in new forward order
  const corners = (base.corners ?? [])
    .map((c) => {
      const s = mapS(c.s);
      return { ...c, s, sFrac: s / L };
    })
    .sort((a, b) => a.sFrac - b.sFrac)
    .map((c, idx) => ({ ...c, id: idx + 1 }));

  // Remap goods placements (flip lateral so physical side matches, resample on reversed spline)
  const goodsPlacements = (base.goodsPlacements ?? []).map((p) => {
    const s = mapS(p.s);
    const lateral = -p.lateral;
    const pt = spline.pointAt(s, lateral);
    return {
      ...p,
      s,
      lateral,
      x: pt.x,
      z: pt.z,
    };
  });

  // Remap department-specific zones, hazards, and landmarks
  const iceZones = base.iceZones
    ? base.iceZones.map((z) => ({ ...z, startS: mapS(z.endS), endS: mapS(z.startS), lateral: -z.lateral }))
    : undefined;

  const conveyorZones = base.conveyorZones
    ? base.conveyorZones.map((z) => ({
        ...z,
        startS: mapS(z.endS),
        endS: mapS(z.startS),
      }))
    : undefined;

  const forkliftCrossings = base.forkliftCrossings
    ? base.forkliftCrossings.map((fl) => {
        const s = mapS(fl.s);
        const f = spline.sampleAtS(s);
        return {
          ...fl,
          s,
          x: f.x,
          z: f.z,
          rightX: f.rightX,
          rightZ: f.rightZ,
          heading: f.heading,
          halfWidth: f.halfWidth,
        };
      })
    : undefined;

  const shutterGates = base.shutterGates
    ? base.shutterGates.map((sg) => {
        const s = mapS(sg.s);
        const f = spline.sampleAtS(s);
        return {
          ...sg,
          s,
          x: f.x,
          z: f.z,
          heading: f.heading,
          halfWidth: f.halfWidth,
        };
      })
    : undefined;

  let watermelonPyramid = base.watermelonPyramid;
  if (base.watermelonPyramid) {
    const s = mapS(base.watermelonPyramid.s);
    const pt = spline.pointAt(s, -(base.watermelonPyramid.lateral ?? 0.2));
    watermelonPyramid = { ...base.watermelonPyramid, s, x: pt.x, z: pt.z };
  }

  const valueZone = base.valueZone
    ? {
        startS: mapS(base.valueZone.endS),
        endS: mapS(base.valueZone.startS),
        side: -base.valueZone.side,
      }
    : undefined;

  let landmarks = base.landmarks;
  if (base.landmarks) {
    landmarks = { ...base.landmarks };
    if (Array.isArray(base.landmarks.chestFreezerS)) {
      landmarks.chestFreezerS = base.landmarks.chestFreezerS.map(mapS);
    }
    if (typeof base.landmarks.truckS === 'number') {
      landmarks.truckS = mapS(base.landmarks.truckS);
    }
    if (typeof base.landmarks.clockS === 'number') {
      landmarks.clockS = mapS(base.landmarks.clockS);
    }
  }

  return {
    ...base,
    name: `${base.name} (REV)`,
    reversed: true,
    driversReadTheSigns: true,
    spline,
    totalLength: L,
    corners,
    expressLane: expressLanes[0] ?? null,
    expressLanes,
    gridSlots: layOutGrid(spline, departmentOf(base.departmentId).rules),
    goodsPlacements,
    ...(iceZones ? { iceZones } : {}),
    ...(conveyorZones ? { conveyorZones } : {}),
    ...(forkliftCrossings ? { forkliftCrossings } : {}),
    ...(shutterGates ? { shutterGates } : {}),
    ...(watermelonPyramid ? { watermelonPyramid } : {}),
    ...(valueZone ? { valueZone } : {}),
    ...(landmarks ? { landmarks } : {}),
  };
}
