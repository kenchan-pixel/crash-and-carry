// Closing Bell (Aisle 4 11:58 Finale) ~855m circuit with 7 named corners, 2 lowering security
// shutters, EXPRESS shortcut bypassing Shutter Two, Lap 2+ warm dim pulse, 11:58 clock, ~120-load goods.

import { CLOSING_BELL, HEX, PALETTE } from '../tuning.js';
import { createTrackSpline } from '../track-spline.js';

// Right-handed Y-up Three.js loop: starting straight runs along +Z; -X is screen RIGHT.
// Shutter Two (0.75*L) sits on the sweeping outer arc (0.68..0.82*L), with EXPRESS cutting inside right!
const RAW_CONTROL_POINTS = [
  { x: 0, z: 0, w: 8.2 },         // Checkout finish arch (s=0)
  { x: 0, z: 58, w: 8.4 },        // Home straight launch
  { x: -26, z: 118, w: 8.4 },     // Corner 1: LAST CALL entry
  { x: -86, z: 136, w: 8.2 },     // LAST CALL sweeping right
  { x: -144, z: 106, w: 7.8 },    // Corner 2: TILL ESS left kick
  { x: -124, z: 52, w: 7.6 },     // TILL ESS right flick
  { x: -168, z: 0, w: 7.8 },      // Corner 3: SHUTTER ONE approach
  { x: -174, z: -66, w: 8.0 },    // Straight through Shutter One (~0.36*L)
  { x: -134, z: -126, w: 7.8 },   // Corner 4: CLOCK TURN (~0.50*L giant 11:58 clock + Golden TV!)
  { x: -70, z: -150, w: 8.0 },    // Corner 5: LIGHTS OUT fast backstretch
  { x: -8, z: -160, w: 8.2 },     // Shutter Two bend entry (0.68*L EXPRESS splits inside right)
  { x: 54, z: -134, w: 8.4 },     // Corner 6: SHUTTER TWO outer arc (~0.75*L)
  { x: 64, z: -70, w: 8.2 },      // SHUTTER TWO exit (0.82*L EXPRESS rejoins)
  { x: 28, z: -56, w: 7.8 },      // Corner 7: HOME STRAIGHT kink
  { x: 0, z: -40, w: 8.0 },       // Straighten onto Checkout grid
];

export const NAMED_CORNERS = Object.freeze([
  { id: 1, name: 'LAST CALL', sFrac: 0.13, note: 'SWEEPING OPENING DRIFT' },
  { id: 2, name: 'TILL ESS', sFrac: 0.25, note: 'TIGHT CHECKOUT LANE CHICANE' },
  { id: 3, name: 'SHUTTER ONE', sFrac: 0.36, note: 'LOWERS EACH LAP — MIND TALL STACKS' },
  { id: 4, name: 'CLOCK TURN', sFrac: 0.50, note: '11:58 CLOCK — GOLDEN TV INSIDE' },
  { id: 5, name: 'LIGHTS OUT', sFrac: 0.61, note: 'DIMMING AISLE — FAST BACKSTRETCH' },
  { id: 6, name: 'SHUTTER TWO', sFrac: 0.75, note: 'EXPRESS INSIDE BYPASSES SHUTTER' },
  { id: 7, name: 'HOME STRAIGHT', sFrac: 0.90, note: 'FINAL DASH TO CHECKOUT ARCH' },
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
        uid: `cb-good-${seq++}`,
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

  // Total load = 120 across track (tv:6, turkey:5, vacuum:5, watermelon:4, soda:3, oil:2, flour:2, tp:1)
  // Early straight (reachable within 6 seconds)
  addCluster(0.04, -2.6, ['soda', 'flour', 'tp'], -1, 'aisle');          // 6
  addCluster(0.075, 2.8, ['watermelon', 'oil'], -1, 'aisle');            // 6
  addCluster(0.115, -3.2, ['tv', 'tp'], -1, 'value');                    // 7

  // Last Call & Till Ess
  addCluster(0.17, -3.6, ['turkey', 'soda'], -1, 'value');               // 8
  addCluster(0.23, 2.8, ['watermelon', 'oil', 'tp'], -1, 'aisle');       // 7
  addCluster(0.29, -2.8, ['soda', 'flour', 'oil'], -1, 'aisle');         // 7

  // Shutter One approach & exit
  addCluster(0.34, 3.0, ['turkey', 'tp'], -1, 'aisle');                  // 6
  addCluster(0.41, -3.2, ['tv', 'flour'], -1, 'value');                  // 8

  // Corner 4: Clock Turn (Golden TV on inner apex!)
  addCluster(0.495, 3.6, ['tv', 'oil', 'tp'], 0, 'golden-apex');         // 9
  addCluster(0.55, -3.2, ['vacuum', 'oil'], -1, 'value');                // 7

  // Corner 5: Lights Out backstretch
  addCluster(0.61, 3.4, ['turkey', 'flour', 'tp'], -1, 'value');         // 8
  addCluster(0.665, -3.0, ['soda', 'oil', 'watermelon'], -1, 'aisle');   // 9

  // Corner 6: Shutter Two outer loop (high-value reward for taking shutter route)
  addCluster(0.735, -3.8, ['tv', 'watermelon'], -1, 'value');            // 10
  addCluster(0.79, -3.4, ['vacuum', 'oil'], -1, 'value');                // 7

  // Corner 7: Home Straight sprint
  addCluster(0.86, 2.8, ['soda', 'flour', 'tp'], -1, 'aisle');           // 6
  addCluster(0.925, -2.6, ['watermelon', 'oil', 'soda'], -1, 'aisle');   // 9
  // Total = 6+6+7+8+7+7+6+8+9+7+8+9+10+7+6+9 = 120!
  return placements;
}

export function createClosingBellCircuit() {
  const rawSpline = createTrackSpline(RAW_CONTROL_POINTS, 28);
  const scale = CLOSING_BELL.targetLength / rawSpline.totalLength;
  const scaledPoints = RAW_CONTROL_POINTS.map((p) => ({
    x: p.x * scale,
    y: 0,
    z: p.z * scale,
    w: p.w,
  }));
  const spline = createTrackSpline(scaledPoints, 30);
  const L = spline.totalLength;

  // EXPRESS shortcut cutting inside right (+lateral) to bypass Shutter Two (0.68*L .. 0.82*L)
  const expressStartS = 0.68 * L;
  const expressEndS = 0.82 * L;
  const eStart = spline.pointAt(expressStartS, 3.8);
  const eEnd = spline.pointAt(expressEndS, 3.8);
  const midRef = spline.sampleAtS((expressStartS + expressEndS) * 0.5);
  const expressMid = {
    x: (eStart.x + eEnd.x) * 0.5 + midRef.rightX * 2.6,
    z: (eStart.z + eEnd.z) * 0.5 + midRef.rightZ * 2.6,
  };
  const expressGatePos = {
    x: eStart.x + (expressMid.x - eStart.x) * 0.35,
    z: eStart.z + (expressMid.z - eStart.z) * 0.35,
    heading: Math.atan2(expressMid.x - eStart.x, expressMid.z - eStart.z),
  };

  const makeShutterGate = (id, sFrac) => {
    const s = sFrac * L;
    const f = spline.sampleAtS(s);
    return {
      id,
      s,
      x: f.x,
      z: f.z,
      heading: f.heading,
      halfWidth: f.halfWidth,
      lapHeights: CLOSING_BELL.shutterLapHeights,
      loadThresholds: CLOSING_BELL.shutterLoadThresholds,
    };
  };

  // Starting grid: 4 rows x 2 columns behind s = 0
  const gridSlots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const backDist = 6.5 + row * CLOSING_BELL.gridRowSpacing + col * 1.4;
    const s = spline.wrapS(L - backDist);
    const lateral = (col === 0 ? -1 : 1) * CLOSING_BELL.gridColOffset;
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
    id: CLOSING_BELL.id,
    departmentId: CLOSING_BELL.id,
    name: CLOSING_BELL.name,
    subtitle: CLOSING_BELL.subtitle,
    targetLapSec: CLOSING_BELL.targetLapSec,
    wallHeight: CLOSING_BELL.wallHeight,
    shelfSpacing: CLOSING_BELL.shelfSpacing,
    lightsOutLap: CLOSING_BELL.lightsOutLap,
    theme: {
      primaryHex: HEX.tomato,
      secondaryHex: HEX.wood,
      floorAHex: HEX.closingFloorA,
      floorBHex: HEX.closingFloorB,
      floorACss: PALETTE.closingFloorA,
      floorBCss: PALETTE.closingFloorB,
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
      halfWidth: CLOSING_BELL.expressHalfWidth,
      savedMeters: Math.round(
        (expressEndS - expressStartS) -
          (Math.hypot(expressMid.x - eStart.x, expressMid.z - eStart.z) +
            Math.hypot(eEnd.x - expressMid.x, eEnd.z - expressMid.z))
      ),
    },
    shutterGates: [
      makeShutterGate('shutter-1', 0.36),
      makeShutterGate('shutter-2', 0.75),
    ],
    valueZone: {
      startS: 0.69 * L,
      endS: 0.81 * L,
      side: -1,
    },
    landmarks: {
      clockS: 0.50 * L,
    },
    gridSlots,
    goodsPlacements: buildGoodsPlacements(spline),
  };
}
