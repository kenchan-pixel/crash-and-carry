// Builds a raceable circuit from a short plan: a silhouette in map metres (x to the right, y up the map, first
// point on the checkout line), the shelves' stock, the EXPRESS lanes and the hazards of its department.
// Places along the lap are written as shares of it: 0.25 is a quarter of the way round.

import { createTrackSpline } from '../track-spline.js';
import { departmentOf } from './departments.js';
import { spreadEvenly, walkOutline } from './rounded-outline.js';

const POINT_SPACING = 10;
const SAMPLES_PER_POINT = 5;
const GRID = { rows: 4, firstRow: 6.5, stagger: 1.4 };
const GOODS_SPACING = 3.8;
const LANE_DOOR = 4.2; // metres inside the road's edge, where an EXPRESS lane begins and ends
const LANE_GATE_AT = 0.5;
const ICE_HALF_WIDTH = 3.8;

// The drawing at the size it is raced: `size` enlarges the whole silhouette, bends included, while the aisle keeps
// its width. So a bend that proves too sharp for the carts opens up without changing the picture.
function walkTrack({ outline, halfWidth, size = 1 }) {
  const enlarged = outline.map((corner) => ({ ...corner, at: corner.at.map((v) => v * size), bend: (corner.bend ?? 0) * size }));
  return walkOutline(enlarged, halfWidth);
}

// Four rows of two behind the checkout line; the shopper starts from the last slot.
export function layOutGrid(spline, { gridRowSpacing, gridColOffset }) {
  return Array.from({ length: GRID.rows * 2 }, (_, gridIndex) => {
    const column = gridIndex % 2;
    const back = GRID.firstRow + Math.floor(gridIndex / 2) * gridRowSpacing + column * GRID.stagger;
    const s = spline.wrapS(spline.totalLength - back);
    const lateral = (column === 0 ? -1 : 1) * gridColOffset;
    const { x, z, heading } = spline.pointAt(s, lateral);
    return { gridIndex, s, lateral, x, z, heading };
  });
}

// An EXPRESS lane cuts across the inside of the lap. `bow` pushes its middle off the straight line, `gateAt` is
// how far along its first leg the gate stands, so that it never reaches into the road.
function cutExpressLane(spline, { from, to, bow = 0, gateAt = LANE_GATE_AT }, halfWidth) {
  const [startS, endS] = [from * spline.totalLength, to * spline.totalLength];
  const [entryPos, exitPos] = [startS, endS].map((s) => spline.pointAt(s, spline.sampleAtS(s).halfWidth - LANE_DOOR));
  const middle = spline.sampleAtS((startS + endS) / 2);
  const midPos = {
    x: (entryPos.x + exitPos.x) / 2 + middle.rightX * bow,
    z: (entryPos.z + exitPos.z) / 2 + middle.rightZ * bow,
  };
  const legs = Math.hypot(midPos.x - entryPos.x, midPos.z - entryPos.z) + Math.hypot(exitPos.x - midPos.x, exitPos.z - midPos.z);
  const gatePos = {
    x: entryPos.x + (midPos.x - entryPos.x) * gateAt,
    z: entryPos.z + (midPos.z - entryPos.z) * gateAt,
    heading: Math.atan2(midPos.x - entryPos.x, midPos.z - entryPos.z),
  };
  return { startS, endS, entryPos, midPos, exitPos, gatePos, gateAt, halfWidth, savedMeters: Math.round(endS - startS - legs) };
}

// Each shelf is [place, metres right of the middle, goods]; a good written in capitals is the golden one.
function stockGoods(spline, shelves, trackId) {
  const placements = [];
  for (const [at, side, goods] of shelves) {
    goods.split(' ').forEach((word, i) => {
      const s = spline.wrapS(at * spline.totalLength + i * GOODS_SPACING);
      const lateral = side + (i % 2 === 0 ? -0.4 : 0.4);
      const { x, z } = spline.pointAt(s, lateral);
      const golden = word === word.toUpperCase();
      placements.push({ uid: `${trackId}-good-${placements.length + 1}`, goodId: word.toLowerCase(), golden, s, lateral, x, z, tag: golden ? 'golden-apex' : 'aisle' });
    });
  }
  return placements;
}

const HAZARDS = {
  // One pyramid of melons on the road. From lap 2 it falls over the first cart that touches it.
  pyramid(spline, { at, side = 0.2 }, rules) {
    const s = at * spline.totalLength;
    const { x, z } = spline.pointAt(s, side);
    return { watermelonPyramid: { s, x, z, lateral: side, radius: 2.3, triggerLap: rules.pyramidLapTrigger, melonCount: rules.pyramidMelonCount } };
  },
  // [from, to, metres right of the middle]. Patches leave a dry line on their other side.
  ice(spline, patches, rules) {
    const L = spline.totalLength;
    return {
      iceZones: patches.map(([from, to, lateral]) => ({ startS: from * L, endS: to * L, lateral, halfWidth: ICE_HALF_WIDTH })),
      fogStartLap: rules.fogStartLap,
    };
  },
  belts(spline, belts, rules) {
    const L = spline.totalLength;
    return { conveyorZones: belts.map(([from, to]) => ({ startS: from * L, endS: to * L, boostSpeed: rules.conveyorBoostSpeed })) };
  },
  // [place, the lap from which this forklift drives].
  forklifts(spline, crossings, rules) {
    return {
      forkliftCrossings: crossings.map(([at, activeFromLap], i) => {
        const s = at * spline.totalLength;
        const { x, z, rightX, rightZ, heading, halfWidth } = spline.sampleAtS(s);
        return { id: `fl-${i + 1}`, s, x, z, rightX, rightZ, heading, halfWidth, periodSec: rules.forkliftPeriodSec, warnSec: rules.forkliftWarnSec, activeFromLap };
      }),
    };
  },
  shutters(spline, places, rules) {
    return {
      shutterGates: places.map((at, i) => {
        const s = at * spline.totalLength;
        const { x, z, heading, halfWidth } = spline.sampleAtS(s);
        return { id: `shutter-${i + 1}`, s, x, z, heading, halfWidth, lapHeights: rules.shutterLapHeights, loadThresholds: rules.shutterLoadThresholds };
      }),
      lightsOutLap: rules.lightsOutLap,
    };
  },
  // Big things to steer by: open chest freezers, the lorry, the closing-time clock.
  freezers: (spline, places) => ({ landmarks: { chestFreezerS: places.map((at) => at * spline.totalLength) } }),
  lorry: (spline, at) => ({ landmarks: { truckS: at * spline.totalLength } }),
  clock: (spline, at) => ({ landmarks: { clockS: at * spline.totalLength } }),
};

export function createTrack(departmentId, plan) {
  const { rules } = departmentOf(departmentId);
  const walk = walkTrack(plan);
  // The map's x runs to the shopper's right; the hall's x runs to the left of someone facing +z.
  const points = spreadEvenly(walk, POINT_SPACING).map(({ x, y, w }) => ({ x: -x, y: 0, z: y, w }));
  const spline = createTrackSpline(points, SAMPLES_PER_POINT, { folded: true });
  const L = spline.totalLength;
  const corners = plan.outline
    .map(({ name }, i) => ({ name, sFrac: walk.marks[i] / walk.length }))
    .filter(({ name }) => name)
    .map((corner, i) => ({ id: i + 1, ...corner, s: corner.sFrac * L }));
  const expressLanes = plan.express.map((lane) => cutExpressLane(spline, lane, rules.expressHalfWidth));
  const hazards = Object.keys(HAZARDS).filter((name) => plan[name] !== undefined).map((name) => HAZARDS[name](spline, plan[name], rules));
  return {
    id: plan.id,
    departmentId,
    name: plan.name,
    spline,
    // Reversing walks the same number of points, so tight bends keep their shape in both directions.
    splineGrain: { points: points.length, samplesPerPoint: SAMPLES_PER_POINT },
    totalLength: L,
    corners,
    expressLane: expressLanes[0],
    expressLanes,
    driversReadTheSigns: true,
    isPicture: true,
    gridSlots: layOutGrid(spline, rules),
    goodsPlacements: stockGoods(spline, plan.goods, plan.id),
    ...Object.assign({}, ...hazards),
  };
}

// What the title screen and the store directory say about a track before anyone builds it.
export function describeTrack(departmentId, plan) {
  const { id, name, shape, question } = plan;
  return Object.freeze({ id, departmentId, name, shape, question, lengthM: Math.round(walkTrack(plan).length) });
}
