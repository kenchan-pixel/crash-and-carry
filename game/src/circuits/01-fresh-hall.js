// Fresh Hall (Aisle 1 Produce Run) ~690m circuit with 6 named corners, EXPRESS shortcut,
// Value Bakery lane, watermelon pyramid hazard, and ~110-load non-restocking goods layout.

import { FRESH_HALL, HEX } from '../tuning.js';
import { createTrackSpline } from '../track-spline.js';

// Right-handed Y-up Three.js loop: starting straight runs along +Z; -X is screen RIGHT.
// Turn 1 Big Bend sweeps RIGHT (-X), with EXPRESS shortcut cutting cleanly on the inside (-X).
const RAW_CONTROL_POINTS = [
  { x: 0, z: 0, w: 8.2 },        // Checkout finish arch (s=0)
  { x: 0, z: 70, w: 8.4 },       // Straight into Turn 1 Big Bend
  { x: -30, z: 106, w: 8.8 },     // Turn 1 Big Bend entry (EXPRESS splits inside right)
  { x: -72, z: 92, w: 8.6 },    // Turn 1 Big Bend apex (long sweeping right bend)
  { x: -92, z: 58, w: 7.8 },    // Turn 2 Apple Kink (EXPRESS rejoins here)
  { x: -116, z: 24, w: 7.4 },    // Produce aisle straight past Watermelon Pyramid
  { x: -108, z: -20, w: 7.6 },   // Turn 3 Juice Corner (tight left-then-right, Golden Melon inside)
  { x: -144, z: -58, w: 7.8 },   // Turn 4 Bakery Sweep entry (Value lane branches wide)
  { x: -138, z: -112, w: 8.0 },  // Turn 4 Bakery Sweep wide arc
  { x: -82, z: -126, w: 7.8 },   // Turn 5 Flower Hairpin entry
  { x: -36, z: -106, w: 7.6 },    // Turn 5 Flower Hairpin apex
  { x: -40, z: -62, w: 7.6 },    // Turn 6 Door Ess left flick
  { x: -10, z: -30, w: 7.8 },    // Turn 6 Door Ess right flick back to Checkout straight
];

export const NAMED_CORNERS = Object.freeze([
  { id: 1, name: 'BIG BEND', sFrac: 0.14, note: 'WIDE DRIFT RIGHT — EXPRESS INSIDE' },
  { id: 2, name: 'APPLE KINK', sFrac: 0.29, note: 'EXPRESS REJOINS — WATCH SIDE BUMPS' },
  { id: 3, name: 'JUICE CORNER', sFrac: 0.44, note: 'SHARP APEX — GOLDEN MELON INSIDE' },
  { id: 4, name: 'BAKERY SWEEP', sFrac: 0.58, note: 'VALUE SHELVES OUTSIDE' },
  { id: 5, name: 'FLOWER HAIRPIN', sFrac: 0.74, note: 'SLOWEST TURN — DRIFT CHARGE' },
  { id: 6, name: 'DOOR ESS', sFrac: 0.88, note: 'LEFT-RIGHT TO CHECKOUT ARCH' },
]);

function buildGoodsPlacements(spline) {
  const L = spline.totalLength;
  const placements = [];
  let seq = 1;

  const addCluster = (sFrac, lateral, goodIds, goldenIndex = -1, tag = 'aisle') => {
    const baseS = sFrac * L;
    goodIds.forEach((goodId, idx) => {
      const s = spline.wrapS(baseS + idx * 3.6);
      const lat = lateral + (idx % 2 === 0 ? -0.4 : 0.4);
      const pt = spline.pointAt(s, lat);
      placements.push({
        uid: `fh-good-${seq++}`,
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

  // Total load ~110 across track so Lap 1 is abundant, Lap 2 contested, Lap 3 scavenged.
  // Early straight (reachable within 6 seconds of start for first-10s hook!)
  addCluster(0.045, -2.6, ['soda', 'oil', 'tp'], -1, 'aisle');
  addCluster(0.075, 2.8, ['watermelon', 'soda', 'tp'], -1, 'aisle');
  addCluster(0.105, -3.2, ['tv', 'oil'], -1, 'value');

  // Turn 1 Big Bend outer (rich goods) + mid-road line visible in cover shot
  addCluster(0.155, -3.8, ['tv', 'watermelon', 'soda'], -1, 'value');
  addCluster(0.205, -2.4, ['watermelon', 'oil', 'soda'], -1, 'aisle');
  addCluster(0.245, 2.6, ['oil', 'tp', 'watermelon'], -1, 'aisle');

  // Turn 2 Apple Kink & Produce Straight
  addCluster(0.295, -2.8, ['soda', 'watermelon', 'tp'], -1, 'aisle');
  addCluster(0.355, -3.2, ['watermelon', 'tv', 'soda'], -1, 'produce');

  // Turn 3 Juice Corner (Golden Watermelon on tight inner apex!)
  addCluster(0.435, -3.6, ['watermelon', 'oil', 'soda'], 0, 'golden-apex');
  addCluster(0.475, 3.2, ['tv', 'tp'], -1, 'value');

  // Turn 4 Bakery Sweep (Value Line: high-value TV + Melons + Soda)
  addCluster(0.555, 3.8, ['tv', 'watermelon', 'soda'], -1, 'value');
  addCluster(0.625, 3.6, ['tv', 'oil', 'watermelon'], -1, 'value');
  addCluster(0.665, -3.0, ['soda', 'tp', 'oil'], -1, 'aisle');

  // Turn 5 Flower Hairpin
  addCluster(0.735, -3.4, ['watermelon', 'soda', 'oil'], -1, 'aisle');
  addCluster(0.79, 3.2, ['tv', 'watermelon', 'tp'], -1, 'value');

  // Turn 6 Door Ess into Checkout Straight
  addCluster(0.865, -2.8, ['soda', 'watermelon', 'oil'], -1, 'aisle');
  addCluster(0.925, 2.6, ['tv', 'oil', 'soda'], -1, 'aisle');

  return placements;
}

export function createFreshHallCircuit() {
  // Scale raw control points so total perimeter hits ~690m cleanly.
  const rawSpline = createTrackSpline(RAW_CONTROL_POINTS, 28);
  const scale = 690 / rawSpline.totalLength;
  const scaledPoints = RAW_CONTROL_POINTS.map((p) => ({
    x: p.x * scale,
    y: 0,
    z: p.z * scale,
    w: p.w,
  }));
  const spline = createTrackSpline(scaledPoints, 30);
  const L = spline.totalLength;

  // EXPRESS shortcut: gentle tangent chord cutting inside right (+lateral) of Turn 1 Big Bend (max load 8)
  const expressStartS = 0.13 * L;
  const expressEndS = 0.265 * L;
  const eStart = spline.pointAt(expressStartS, 3.8);
  const eEnd = spline.pointAt(expressEndS, 3.8);
  const expressMid = {
    x: (eStart.x + eEnd.x) * 0.5 + 1.5,
    z: (eStart.z + eEnd.z) * 0.5 - 3.5,
  };
  const expressGatePos = {
    x: eStart.x + (expressMid.x - eStart.x) * 0.35,
    z: eStart.z + (expressMid.z - eStart.z) * 0.35,
    heading: Math.atan2(expressMid.x - eStart.x, expressMid.z - eStart.z),
  };

  // Watermelon pyramid landmark & Lap 2+ hazard on Produce straight
  const pyramidS = 0.34 * L;
  const pyramidPos = spline.pointAt(pyramidS, 0.2);

  // Starting grid: 4 rows x 2 columns behind s = 0, player (Kit) in 8th (back-left)
  const gridSlots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2; // 0 = left, 1 = right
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

  return {
    id: FRESH_HALL.id,
    departmentId: FRESH_HALL.id,
    name: FRESH_HALL.name,
    subtitle: FRESH_HALL.subtitle,
    targetLapSec: FRESH_HALL.targetLapSec,
    theme: {
      primaryHex: HEX.orange,
      secondaryHex: HEX.teal,
      floorAHex: HEX.floorA,
      floorBHex: HEX.floorB,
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
      halfWidth: FRESH_HALL.expressHalfWidth,
      savedMeters: Math.round(
        (expressEndS - expressStartS) -
          (Math.hypot(expressMid.x - eStart.x, expressMid.z - eStart.z) +
            Math.hypot(eEnd.x - expressMid.x, eEnd.z - expressMid.z))
      ),
    },
    valueZone: {
      startS: 0.52 * L,
      endS: 0.67 * L,
      side: 1, // right/outer shelves
    },
    watermelonPyramid: {
      s: pyramidS,
      x: pyramidPos.x,
      z: pyramidPos.z,
      radius: 2.3,
      triggerLap: FRESH_HALL.pyramidLapTrigger,
      melonCount: FRESH_HALL.pyramidMelonCount,
    },
    gridSlots,
    goodsPlacements: buildGoodsPlacements(spline),
  };
}
