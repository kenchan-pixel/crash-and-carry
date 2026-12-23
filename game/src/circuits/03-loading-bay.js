// Loading Bay (Aisle 3 Freight Dock) ~830m circuit with 7 named corners, EXPRESS shortcut,
// conveyor boost belt, 2 timed forklift crossings, red delivery truck landmark, and ~115-load goods.

import { HEX, LOADING_BAY, PALETTE } from '../tuning.js';
import { createTrackSpline } from '../track-spline.js';

// Right-handed Y-up Three.js loop: starting straight runs along +Z; -X is screen RIGHT.
// Turn 1 Dock Turn sweeps RIGHT (-X), with EXPRESS cutting cleanly inside (+lateral).
const RAW_CONTROL_POINTS = [
  { x: 0, z: 0, w: 8.2 },         // Checkout finish arch (s=0)
  { x: 0, z: 58, w: 8.4 },        // Dock straight launch
  { x: -26, z: 118, w: 8.6 },     // Corner 1: DOCK TURN entry (EXPRESS splits inside)
  { x: -86, z: 134, w: 8.4 },     // DOCK TURN wide arc
  { x: -142, z: 102, w: 8.0 },    // Corner 2: FORKLIFT ESS (EXPRESS rejoins, fl-1 nearby)
  { x: -162, z: 42, w: 7.8 },     // Straight across Forklift Crossing 1
  { x: -136, z: -10, w: 7.8 },    // Corner 3: BELT CORNER into Conveyor Belt
  { x: -184, z: -64, w: 8.0 },    // Conveyor Boost Belt straight
  { x: -166, z: -130, w: 7.6 },   // Corner 4: HIGH RACK inner apex (Golden Turkey!)
  { x: -106, z: -148, w: 7.8 },   // Corner 5: PALLET DIP sweep
  { x: -64, z: -110, w: 7.8 },    // Pallet dip crest
  { x: -16, z: -140, w: 8.0 },    // Forklift Crossing 2 straight
  { x: 38, z: -104, w: 8.2 },     // Corner 6: TRUCK BEND (Red Delivery Truck outside)
  { x: 26, z: -50, w: 7.8 },      // Corner 7: TAPE HAIRPIN entry
  { x: 0, z: -38, w: 8.0 },       // Rejoin Checkout straight cleanly
];

export const NAMED_CORNERS = Object.freeze([
  { id: 1, name: 'DOCK TURN', sFrac: 0.13, note: 'WIDE BAY RIGHT — EXPRESS INSIDE' },
  { id: 2, name: 'FORKLIFT ESS', sFrac: 0.25, note: 'WATCH CROSSING LIGHTS!' },
  { id: 3, name: 'BELT CORNER', sFrac: 0.36, note: 'HIT CONVEYOR FOR +3 M/S BOOST' },
  { id: 4, name: 'HIGH RACK', sFrac: 0.49, note: 'TIGHT APEX — GOLDEN TURKEY INSIDE' },
  { id: 5, name: 'PALLET DIP', sFrac: 0.62, note: 'FLOWING DIP TOWARD CROSSING 2' },
  { id: 6, name: 'TRUCK BEND', sFrac: 0.78, note: 'PAST THE RED DELIVERY RIG' },
  { id: 7, name: 'TAPE HAIRPIN', sFrac: 0.90, note: 'QUICK FLICK TO CHECKOUT' },
]);

function buildGoodsPlacements(spline) {
  const L = spline.totalLength;
  const placements = [];
  let seq = 1;

  const addCluster = (sFrac, lateral, goodIds, goldenIndex = -1, tag = 'aisle') => {
    const baseS = sFrac * L;
    goodIds.forEach((goodId, idx) => {
      const s = spline.wrapS(baseS + idx * 3.8);
      const lat = lateral + (idx % 2 === 0 ? -0.4 : 0.4);
      const pt = spline.pointAt(s, lat);
      placements.push({
        uid: `lb-good-${seq++}`,
        goodId,
        golden: idx === goldenIndex,
        s,
        lateral: lat,
        x: pt.x,
        z: pt.z,
        tag,
      });
    });
  };

  // Total load = 115 across track (tv:6, turkey:5, vacuum:5, watermelon:4, soda:3, oil:2, flour:2, tp:1)
  // Early straight (reachable within 6 seconds)
  addCluster(0.04, -2.6, ['soda', 'oil', 'tp'], -1, 'aisle');            // 6
  addCluster(0.075, 2.8, ['watermelon', 'flour'], -1, 'aisle');          // 6
  addCluster(0.11, -3.2, ['tv', 'tp'], -1, 'value');                     // 7

  // Dock Turn outer value line
  addCluster(0.16, -3.8, ['turkey', 'soda'], -1, 'value');               // 8
  addCluster(0.21, -2.8, ['oil', 'flour', 'tp'], -1, 'aisle');           // 5

  // Forklift Ess & Belt Corner
  addCluster(0.285, 2.8, ['vacuum', 'oil'], -1, 'aisle');                // 7
  addCluster(0.35, -2.6, ['tv', 'oil'], -1, 'conveyor');                 // 8
  addCluster(0.415, 2.4, ['soda', 'flour', 'tp'], -1, 'conveyor');       // 6

  // Corner 4: High Rack (Golden Turkey on inner apex!)
  addCluster(0.485, 3.6, ['turkey', 'oil', 'tp'], 0, 'golden-apex');     // 8
  addCluster(0.54, -3.2, ['watermelon', 'flour'], -1, 'value');          // 6

  // Corner 5: Pallet Dip & Forklift 2
  addCluster(0.605, 3.4, ['tv', 'soda'], -1, 'value');                   // 9
  addCluster(0.655, -3.0, ['oil', 'flour', 'tp'], -1, 'aisle');          // 5
  addCluster(0.72, 3.0, ['vacuum', 'oil', 'tp'], -1, 'aisle');           // 8

  // Corner 6: Truck Bend (high-value freight goods)
  addCluster(0.785, -3.6, ['turkey', 'flour', 'oil'], -1, 'value');      // 9
  addCluster(0.845, 3.0, ['watermelon', 'soda'], -1, 'aisle');           // 7

  // Corner 7: Tape Hairpin into Checkout Straight
  addCluster(0.915, -2.6, ['tv', 'flour', 'oil'], -1, 'aisle');          // 10
  return placements;
}

export function createLoadingBayCircuit() {
  const rawSpline = createTrackSpline(RAW_CONTROL_POINTS, 28);
  const scale = LOADING_BAY.targetLength / rawSpline.totalLength;
  const scaledPoints = RAW_CONTROL_POINTS.map((p) => ({
    x: p.x * scale,
    y: 0,
    z: p.z * scale,
    w: p.w,
  }));
  const spline = createTrackSpline(scaledPoints, 30);
  const L = spline.totalLength;

  // EXPRESS shortcut cutting inside Turn 1/2 (Dock Turn into Forklift Ess)
  const expressStartS = 0.105 * L;
  const expressEndS = 0.22 * L;
  const eStart = spline.pointAt(expressStartS, 3.8);
  const eEnd = spline.pointAt(expressEndS, 3.8);
  const midRef = spline.sampleAtS((expressStartS + expressEndS) * 0.5);
  const expressMid = {
    x: (eStart.x + eEnd.x) * 0.5 + midRef.rightX * 2.4,
    z: (eStart.z + eEnd.z) * 0.5 + midRef.rightZ * 2.4,
  };
  const expressGatePos = {
    x: eStart.x + (expressMid.x - eStart.x) * 0.35,
    z: eStart.z + (expressMid.z - eStart.z) * 0.35,
    heading: Math.atan2(expressMid.x - eStart.x, expressMid.z - eStart.z),
  };

  const makeForkliftCrossing = (id, sFrac, activeFromLap) => {
    const s = sFrac * L;
    const f = spline.sampleAtS(s);
    return {
      id,
      s,
      x: f.x,
      z: f.z,
      rightX: f.rightX,
      rightZ: f.rightZ,
      heading: f.heading,
      halfWidth: f.halfWidth,
      periodSec: LOADING_BAY.forkliftPeriodSec,
      warnSec: LOADING_BAY.forkliftWarnSec,
      activeFromLap,
    };
  };

  // Starting grid: 4 rows x 2 columns behind s = 0
  const gridSlots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const backDist = 6.5 + row * LOADING_BAY.gridRowSpacing + col * 1.4;
    const s = spline.wrapS(L - backDist);
    const lateral = (col === 0 ? -1 : 1) * LOADING_BAY.gridColOffset;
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

  return {
    id: LOADING_BAY.id,
    departmentId: LOADING_BAY.id,
    name: LOADING_BAY.name,
    subtitle: LOADING_BAY.subtitle,
    targetLapSec: LOADING_BAY.targetLapSec,
    wallHeight: LOADING_BAY.wallHeight,
    shelfSpacing: LOADING_BAY.shelfSpacing,
    theme: {
      primaryHex: HEX.mustard,
      secondaryHex: HEX.wood,
      floorAHex: HEX.bayFloorA,
      floorBHex: HEX.bayFloorB,
      floorACss: PALETTE.bayFloorA,
      floorBCss: PALETTE.bayFloorB,
      ceilingHex: HEX.paperLight,
    },
    spline,
    totalLength: L,
    corners: NAMED_CORNERS.map((c) => ({ ...c, s: c.sFrac * L })),
    expressLane: {
      startS: expressStartS,
      endS: expressEndS,
      entryPos: eStart,
      midPos: expressMid,
      exitPos: eEnd,
      gatePos: expressGatePos,
      halfWidth: LOADING_BAY.expressHalfWidth,
      savedMeters: Math.round(
        (expressEndS - expressStartS) -
          (Math.hypot(expressMid.x - eStart.x, expressMid.z - eStart.z) +
            Math.hypot(eEnd.x - expressMid.x, eEnd.z - expressMid.z))
      ),
    },
    conveyorZones: [
      { startS: 0.34 * L, endS: 0.45 * L, boostSpeed: LOADING_BAY.conveyorBoostSpeed },
    ],
    forkliftCrossings: [
      makeForkliftCrossing('fl-1', 0.24, 1),
      makeForkliftCrossing('fl-2', 0.68, 2),
    ],
    valueZone: {
      startS: 0.46 * L,
      endS: 0.62 * L,
      side: 1,
    },
    landmarks: {
      truckS: 0.78 * L,
    },
    gridSlots,
    goodsPlacements: buildGoodsPlacements(spline),
  };
}
