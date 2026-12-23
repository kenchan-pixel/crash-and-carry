// The Frozen Vault from lap two on: a sack of frozen peas has burst in a bend and stays there. It is a slick like
// a dropped bottle of oil, only nobody threw it. Its place is worked out from the track and never changes.

import { layBoostPads } from './boost-pads.js';
import { expressLanesOf } from './express-lane.js';
import { racingLineOf } from './racing-line.js';
import { placeInLane } from './ramp-jump.js';
import { BOOST_PAD } from './tuning.js';
import { valueLinesOf } from './value-line.js';

export const PEA_SPILL = Object.freeze({ radius: 2.1, fromLap: 2 });

const LOOK_EVERY = 3;
const SIDES = [-2, -1.5, -1, 1, 1.5, 2]; // metres off the middle: a cart fits past on either side
const OFF_LINE = 4; // metres from the fast line: whoever drives a clean bend never touches a pea
const START_AREA = { from: -45, to: 60 };
const ICE_ROOM = 10; // nobody should have to dodge while sliding
const GOODS_ROOM = 9;
const LANE_ROOM = 9;
const SWEPT_AFTER = 60; // metres past it: next lap it can catch the same cart again

const spots = new WeakMap();

function isTaken(circuit, s, lateral) {
  const { spline, boostPads, iceZones, goodsPlacements } = circuit;
  const { x, z } = spline.pointAt(s, lateral);
  const isNear = (place, metres) => Math.abs(spline.signedDeltaS(place, s)) < metres;
  const isIn = (from, to) => spline.wrapS(s - from) < spline.wrapS(to - from);
  return (
    isIn(START_AREA.from, START_AREA.to) ||
    iceZones.some(({ startS, endS }) => isIn(startS - ICE_ROOM, endS + ICE_ROOM)) ||
    goodsPlacements.some((good) => isNear(good.s, GOODS_ROOM)) ||
    boostPads.some((pad) => isNear(pad.s, BOOST_PAD.length / 2 + 8)) ||
    valueLinesOf(circuit).some(({ startS, length }) => isIn(startS - 6, startS + length + 4)) ||
    expressLanesOf(circuit).some((lane) => placeInLane(lane, x, z).off < lane.halfWidth + LANE_ROOM)
  );
}

// Where the bend is sharpest, just outside the fast line: it catches whoever drifts wide.
export function peaSpillOf(circuit) {
  if (!circuit.iceZones) return null;
  if (spots.has(circuit)) return spots.get(circuit);
  circuit.boostPads ??= layBoostPads(circuit);
  const { spline } = circuit;
  const line = racingLineOf(spline);
  let best = null;
  for (let s = 0; s < spline.totalLength; s += LOOK_EVERY) {
    for (const lateral of SIDES) {
      const rating = Math.abs(line.turnBetween(s, -14, 14)) - Math.abs(Math.abs(line.sideAt(s) - lateral) - OFF_LINE) * 0.12;
      if ((best && rating <= best.rating) || isTaken(circuit, s, lateral)) continue;
      const { x, z, heading } = spline.pointAt(s, lateral);
      best = { s, lateral, x, z, heading, rating };
    }
  }
  spots.set(circuit, best);
  return best;
}

export function stepPeaSpill({ racers, itemWorld }, circuit) {
  const spot = peaSpillOf(circuit);
  if (!spot) return;
  let spill = itemWorld.slicks.find(({ kind }) => kind === 'peas');
  if (!spill) {
    if (racers.every(({ lap }) => lap < PEA_SPILL.fromLap)) return;
    const { s, lateral, x, z, heading } = spot;
    spill = { uid: 'pea-spill', kind: 'peas', ownerId: null, s, lateral, x, z, heading, radius: PEA_SPILL.radius, ttl: Infinity, graceTimer: 0, hitIds: new Set() };
    itemWorld.slicks.push(spill);
  }
  for (const { id, trackS } of racers) {
    if (spill.hitIds.has(id) && Math.abs(circuit.spline.signedDeltaS(spill.s, trackS)) > SWEPT_AFTER) spill.hitIds.delete(id);
  }
}
