// Circuit registry for all 4 CRASH & CARRY supermarket departments, plus clean reverse-direction support.

import { CLOSING_BELL, FRESH_HALL, FROZEN_VAULT, LOADING_BAY } from '../tuning.js';
import { createTrackSpline } from '../track-spline.js';
import { createFreshHallCircuit } from './01-fresh-hall.js';
import { createFrozenVaultCircuit } from './02-frozen-vault.js';
import { createLoadingBayCircuit } from './03-loading-bay.js';
import { createClosingBellCircuit } from './04-closing-bell.js';

export const CIRCUIT_LIST = Object.freeze([
  Object.freeze({
    id: FRESH_HALL.id,
    name: FRESH_HALL.name,
    subtitle: FRESH_HALL.subtitle,
    targetLapSec: FRESH_HALL.targetLapSec,
    lengthM: 615,
    tag: 'PRODUCE',
  }),
  Object.freeze({
    id: FROZEN_VAULT.id,
    name: FROZEN_VAULT.name,
    subtitle: FROZEN_VAULT.subtitle,
    targetLapSec: FROZEN_VAULT.targetLapSec,
    lengthM: FROZEN_VAULT.targetLength,
    tag: 'ICE + FOG',
  }),
  Object.freeze({
    id: LOADING_BAY.id,
    name: LOADING_BAY.name,
    subtitle: LOADING_BAY.subtitle,
    targetLapSec: LOADING_BAY.targetLapSec,
    lengthM: LOADING_BAY.targetLength,
    tag: 'FORKLIFTS',
  }),
  Object.freeze({
    id: CLOSING_BELL.id,
    name: CLOSING_BELL.name,
    subtitle: CLOSING_BELL.subtitle,
    targetLapSec: CLOSING_BELL.targetLapSec,
    lengthM: CLOSING_BELL.targetLength,
    tag: 'SHUTTERS',
  }),
]);

const CIRCUIT_FACTORIES = {
  [FRESH_HALL.id]: createFreshHallCircuit,
  [FROZEN_VAULT.id]: createFrozenVaultCircuit,
  [LOADING_BAY.id]: createLoadingBayCircuit,
  [CLOSING_BELL.id]: createClosingBellCircuit,
};

function buildReversedCircuit(base) {
  const baseL = base.totalLength;
  const controlCount = 18;
  const revControlPoints = [];
  for (let i = 0; i < controlCount; i++) {
    // Walk backwards from s=0 so finish arch stays at s=0 and racers head opposite direction
    const srcS = base.spline.wrapS(baseL - (i / controlCount) * baseL);
    const f = base.spline.sampleAtS(srcS);
    revControlPoints.push({ x: f.x, y: f.y ?? 0, z: f.z, w: f.halfWidth });
  }

  const spline = createTrackSpline(revControlPoints, 30);
  const L = spline.totalLength;
  const mapS = (oldS) => spline.wrapS(L - (oldS / baseL) * L);

  // Recompute 4x2 staggered grid slots behind s = 0 in the new reversed direction
  const gridSlots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const backDist = 6.5 + row * FRESH_HALL.gridRowSpacing + col * 1.4;
    const s = spline.wrapS(L - backDist);
    const lateral = (col === 0 ? -1 : 1) * FRESH_HALL.gridColOffset;
    const pt = spline.pointAt(s, lateral);
    gridSlots.push({
      gridIndex: i,
      s,
      lateral,
      x: pt.x,
      z: pt.z,
      heading: pt.heading,
    });
  }

  // Swap EXPRESS entry/exit and recompute gatePos heading along the reversed shortcut
  let expressLane = null;
  if (base.expressLane) {
    const newStartS = mapS(base.expressLane.endS);
    const newEndS = mapS(base.expressLane.startS);
    const entryProj = spline.projectPoint(base.expressLane.exitPos.x, base.expressLane.exitPos.z, newStartS);
    const exitProj = spline.projectPoint(base.expressLane.entryPos.x, base.expressLane.entryPos.z, newEndS);
    const entryPos = {
      ...entryProj.frame,
      x: base.expressLane.exitPos.x,
      z: base.expressLane.exitPos.z,
      lateralOffset: entryProj.lateral,
    };
    const exitPos = {
      ...exitProj.frame,
      x: base.expressLane.entryPos.x,
      z: base.expressLane.entryPos.z,
      lateralOffset: exitProj.lateral,
    };
    const midPos = { x: base.expressLane.midPos.x, z: base.expressLane.midPos.z };
    const gatePos = {
      x: entryPos.x + (midPos.x - entryPos.x) * 0.35,
      z: entryPos.z + (midPos.z - entryPos.z) * 0.35,
      heading: Math.atan2(midPos.x - entryPos.x, midPos.z - entryPos.z),
    };
    const arcDist = spline.wrapS(exitProj.s - entryProj.s);
    const chordDist =
      Math.hypot(midPos.x - entryPos.x, midPos.z - entryPos.z) +
      Math.hypot(exitPos.x - midPos.x, exitPos.z - midPos.z);

    expressLane = {
      startS: entryProj.s,
      endS: exitProj.s,
      entryPos,
      midPos,
      exitPos,
      gatePos,
      halfWidth: base.expressLane.halfWidth,
      savedMeters: Math.round(arcDist - chordDist),
    };
  }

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
    const pt = spline.pointAt(s, -0.2);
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
    spline,
    totalLength: L,
    corners,
    expressLane,
    gridSlots,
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

export function createCircuit(circuitId = FRESH_HALL.id, { reverse = false } = {}) {
  const factory = CIRCUIT_FACTORIES[circuitId] ?? createFreshHallCircuit;
  const circuit = factory();
  if (!reverse) {
    circuit.reversed = false;
    return circuit;
  }
  return buildReversedCircuit(circuit);
}
