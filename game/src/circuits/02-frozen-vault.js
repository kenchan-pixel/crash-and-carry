// Frozen Vault (Aisle 2 Chiller Loop) ~800m circuit with 6 named corners, EXPRESS shortcut,
// 2 icy slip zones, Lap 2+ freezer fog, chest freezer banks, and ~115-load goods layout.

import { FROZEN_VAULT, HEX, PALETTE } from '../tuning.js';
import { createTrackSpline } from '../track-spline.js';

// Right-handed Y-up Three.js loop: starting straight runs along +Z; -X is screen RIGHT.
// Turn 1 Curtain Bend sweeps RIGHT (-X), with EXPRESS cutting cleanly inside (+lateral).
const RAW_CONTROL_POINTS = [
  { x: 0, z: 0, w: 8.2 },         // Checkout finish arch (s=0)
  { x: 0, z: 54, w: 8.4 },        // Start straight into Curtain Bend
  { x: -24, z: 108, w: 8.6 },     // Corner 1: CURTAIN BEND entry (EXPRESS splits inside)
  { x: -82, z: 122, w: 8.6 },     // CURTAIN BEND wide apex
  { x: -134, z: 94, w: 8.2 },     // EXPRESS rejoins entering Ice Ess
  { x: -125, z: 42, w: 7.8 },     // Corner 2: ICE ESS left kick (ice zone 1)
  { x: -164, z: 0, w: 8.0 },      // ICE ESS right sweep
  { x: -148, z: -56, w: 7.6 },    // Corner 3: CHEST TURN entry
  { x: -117, z: -85, w: 7.6 },    // CHEST TURN inner apex (Golden Watermelon!)
  { x: -124, z: -136, w: 8.2 },   // Corner 4: LONG FROST entry (chest freezer banks)
  { x: -77, z: -158, w: 8.4 },    // LONG FROST sweeping ice arc (ice zone 2)
  { x: -14, z: -136, w: 8.0 },    // Corner 5: PEAS sweeping right bend
  { x: 18, z: -84, w: 7.8 },      // Corner 6: THAW chicane entry
  { x: 0, z: -40, w: 8.0 },       // Straighten onto Checkout grid straight
];

export const NAMED_CORNERS = Object.freeze([
  { id: 1, name: 'CURTAIN BEND', sFrac: 0.14, note: 'WIDE DRIFT RIGHT — EXPRESS INSIDE' },
  { id: 2, name: 'ICE ESS', sFrac: 0.30, note: 'SLIPPERY ICE S-CURVE — FAST DRIFT CHARGE' },
  { id: 3, name: 'CHEST TURN', sFrac: 0.44, note: 'TIGHT APEX — GOLDEN MELON INSIDE' },
  { id: 4, name: 'LONG FROST', sFrac: 0.60, note: 'OPEN CHEST FREEZERS — ICE SWEEP' },
  { id: 5, name: 'PEAS', sFrac: 0.76, note: 'WIDE FREEZER DRIFT — HOLD LINE' },
  { id: 6, name: 'THAW', sFrac: 0.89, note: 'CHICANE BACK TO CHECKOUT ARCH' },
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
        uid: `fv-good-${seq++}`,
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

  // Total load ~115 across track (tv:6, turkey:5, vacuum:5, watermelon:4, soda:3, oil:2, flour:2, tp:1)
  // Early straight (reachable within first 6 seconds)
  addCluster(0.04, -2.6, ['soda', 'flour', 'tp'], -1, 'aisle');          // 6
  addCluster(0.075, 2.8, ['vacuum', 'oil'], -1, 'aisle');                // 7
  addCluster(0.11, -3.2, ['watermelon', 'soda'], -1, 'value');           // 7

  // Curtain Bend outer value line
  addCluster(0.16, -3.8, ['tv', 'oil', 'tp'], -1, 'value');              // 9
  addCluster(0.21, -2.6, ['turkey', 'flour'], -1, 'aisle');              // 7

  // Ice Ess (Ice Zone 1)
  addCluster(0.275, 2.6, ['watermelon', 'soda', 'tp'], -1, 'ice');       // 8
  addCluster(0.34, -2.8, ['turkey', 'oil', 'flour'], -1, 'ice');         // 9
  addCluster(0.39, 3.0, ['soda', 'watermelon'], -1, 'ice');              // 7

  // Corner 3: Chest Turn (Golden Watermelon on inner apex!)
  addCluster(0.44, -3.6, ['watermelon', 'oil', 'tp'], 0, 'golden-apex'); // 7
  addCluster(0.49, 3.2, ['tv', 'flour'], -1, 'value');                   // 8

  // Corner 4: Long Frost (Chest Freezer Value Line)
  addCluster(0.555, 3.8, ['turkey', 'soda', 'oil'], -1, 'value');        // 10
  addCluster(0.63, -3.2, ['tv', 'tp'], -1, 'ice');                       // 7
  addCluster(0.695, 3.0, ['watermelon', 'tp'], -1, 'ice');               // 5

  // Corner 5: Peas
  addCluster(0.765, -3.2, ['vacuum', 'oil'], -1, 'aisle');               // 7
  addCluster(0.83, 3.0, ['soda', 'flour', 'tp'], -1, 'aisle');           // 6

  // Corner 6: Thaw into Checkout Straight
  addCluster(0.905, -2.8, ['soda', 'oil'], -1, 'aisle');                 // 5
  return placements;
}

// [from, to (lap fraction), lateral]: patches alternate sides, so there is always a dry line to weave along.
const ICE_PATCHES = [
  [0.25, 0.288, -2.8], [0.302, 0.34, 2.8], [0.354, 0.392, -2.8], [0.406, 0.444, 2.8],
  [0.58, 0.618, 2.8], [0.632, 0.67, -2.8], [0.684, 0.722, 2.8], [0.736, 0.77, -2.8],
];

export function createFrozenVaultCircuit() {
  const rawSpline = createTrackSpline(RAW_CONTROL_POINTS, 28);
  const scale = FROZEN_VAULT.targetLength / rawSpline.totalLength;
  const scaledPoints = RAW_CONTROL_POINTS.map((p) => ({
    x: p.x * scale,
    y: 0,
    z: p.z * scale,
    w: p.w,
  }));
  const spline = createTrackSpline(scaledPoints, 30);
  const L = spline.totalLength;

  // EXPRESS shortcut cutting cleanly inside Turn 1 Curtain Bend (+lateral), exiting right into Ice Zone 1
  const expressStartS = 0.115 * L;
  const expressEndS = 0.24 * L;
  const eStart = spline.pointAt(expressStartS, 3.8);
  const eEnd = spline.pointAt(expressEndS, 3.8);
  const midRef = spline.sampleAtS(((expressStartS + expressEndS) * 0.5));
  const chordMidX = (eStart.x + eEnd.x) * 0.5;
  const chordMidZ = (eStart.z + eEnd.z) * 0.5;
  // Pull midpoint gently inward along right vector of apex for smooth chord
  const expressMid = {
    x: chordMidX + midRef.rightX * 2.5,
    z: chordMidZ + midRef.rightZ * 2.5,
  };
  const expressGatePos = {
    x: eStart.x + (expressMid.x - eStart.x) * 0.35,
    z: eStart.z + (expressMid.z - eStart.z) * 0.35,
    heading: Math.atan2(expressMid.x - eStart.x, expressMid.z - eStart.z),
  };

  // Starting grid: 4 rows x 2 columns behind s = 0
  const gridSlots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const backDist = 6.5 + row * FROZEN_VAULT.gridRowSpacing + col * 1.4;
    const s = spline.wrapS(L - backDist);
    const lateral = (col === 0 ? -1 : 1) * FROZEN_VAULT.gridColOffset;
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
    id: FROZEN_VAULT.id,
    departmentId: FROZEN_VAULT.id,
    name: FROZEN_VAULT.name,
    subtitle: FROZEN_VAULT.subtitle,
    targetLapSec: FROZEN_VAULT.targetLapSec,
    wallHeight: FROZEN_VAULT.wallHeight,
    shelfSpacing: FROZEN_VAULT.shelfSpacing,
    fogStartLap: FROZEN_VAULT.fogStartLap,
    theme: {
      primaryHex: HEX.teal,
      secondaryHex: HEX.rivalNavy,
      floorAHex: HEX.frostFloorA,
      floorBHex: HEX.frostFloorB,
      floorACss: PALETTE.frostFloorA,
      floorBCss: PALETTE.frostFloorB,
      ceilingHex: HEX.frostFloorA,
      fogHex: HEX.frostFloorB,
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
      halfWidth: FROZEN_VAULT.expressHalfWidth,
      savedMeters: Math.round(
        (expressEndS - expressStartS) -
          (Math.hypot(expressMid.x - eStart.x, expressMid.z - eStart.z) +
            Math.hypot(eEnd.x - expressMid.x, eEnd.z - expressMid.z))
      ),
    },
    iceZones: ICE_PATCHES.map(([from, to, lateral]) => ({ startS: from * L, endS: to * L, lateral, halfWidth: 4.2 })),
    valueZone: {
      startS: 0.48 * L,
      endS: 0.64 * L,
      side: 1,
    },
    landmarks: {
      chestFreezerS: [0.46 * L, 0.54 * L, 0.62 * L],
    },
    gridSlots,
    goodsPlacements: buildGoodsPlacements(spline),
  };
}
