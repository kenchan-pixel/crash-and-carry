// SPECIAL OFFER strips on the floor: whoever drives over the arrows is thrown forward. Their places are worked
// out from the shape of the aisle, so any circuit has two to four of them, on the way out of a bend or along a
// straight, and always a little out of the way.

import { applyBoost } from './drift-boost.js';
import { racingLineOf } from './racing-line.js';
import { BOOST_PAD, CART } from './tuning.js';

const LOOK_EVERY = 4;
const SHELF_ROOM = 1.1; // between the strip and where a cart starts to scrape
const STRAIGHT_ENOUGH = [0.35, 0.7]; // radians of bend over the next 45 m; stricter first
const AISLE_TURN = 0.6; // radians the aisle itself may turn under a strip and just past it: more throws a cart at a shelf

function aisleTurn(spline, s) {
  const turn = spline.sampleAtS(s + 18).heading - spline.sampleAtS(s - 4).heading;
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
}

const isNear = (spline, s, place, metres) => Math.abs(spline.signedDeltaS(place, s)) < metres;
const isWithin = (spline, s, { startS, endS }, margin) =>
  spline.wrapS(s - startS + margin) < spline.wrapS(endS - startS) + margin * 2;

function metresToLane({ x, z }, { entryPos, midPos, exitPos }) {
  const toLeg = (a, b) => {
    const [abx, abz] = [b.x - a.x, b.z - a.z];
    const along = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)));
    return Math.hypot(x - a.x - abx * along, z - a.z - abz * along);
  };
  return Math.min(toLeg(entryPos, midPos), toLeg(midPos, exitPos));
}

function isTaken(circuit, spot) {
  const { spline } = circuit;
  const { s } = spot;
  const lanes = circuit.expressLanes ?? (circuit.expressLane ? [circuit.expressLane] : []);
  return (
    isWithin(spline, s, { startS: spline.wrapS(-32), endS: 34 }, 0) || // the grid and the checkout carpet
    lanes.some((lane) => metresToLane(spot, lane) < lane.halfWidth + 5) ||
    (circuit.forkliftCrossings ?? []).some((crossing) => isNear(spline, s, crossing.s, 18)) ||
    (circuit.shutterGates ?? []).some((gate) => isNear(spline, s, gate.s, 12)) ||
    [...(circuit.iceZones ?? []), ...(circuit.conveyorZones ?? [])].some((zone) => isWithin(spline, s, zone, 8)) ||
    Boolean(circuit.watermelonPyramid && isNear(spline, s, circuit.watermelonPyramid.s, 16))
  );
}

function rateSpots(circuit) {
  const { spline } = circuit;
  const line = racingLineOf(spline);
  const spots = [];
  for (let s = 0; s < spline.totalLength; s += LOOK_EVERY) {
    if (aisleTurn(spline, s) > AISLE_TURN) continue;
    const reach = spline.sampleAtS(s).halfWidth - CART.radius * 0.85 - SHELF_ROOM - BOOST_PAD.width / 2;
    for (const lateral of [-reach, reach]) {
      const offLine = Math.abs(lateral - line.sideAt(s));
      const spot = { ...spline.pointAt(s, lateral), s, lateral };
      if (offLine < BOOST_PAD.offLine || isTaken(circuit, spot)) continue;
      const bendAhead = Math.max(...[15, 30, 45].map((to) => Math.abs(line.turnBetween(s, 0, to))));
      const bendBehind = Math.abs(line.turnBetween(s, -45, -5));
      const goodsOnIt = circuit.goodsPlacements.filter(
        (good) => isNear(spline, s, good.s, BOOST_PAD.length / 2 + 1) && Math.abs(good.lateral - lateral) < BOOST_PAD.width / 2 + 0.6
      ).length;
      spots.push({ spot, bendAhead, rating: Math.min(1, bendBehind) - bendAhead * 1.5 - goodsOnIt * 0.6 - offLine * 0.04 });
    }
  }
  return spots.sort((a, b) => b.rating - a.rating || a.spot.s - b.spot.s);
}

export function layBoostPads(circuit) {
  const { spline } = circuit;
  const spots = rateSpots(circuit);
  const wanted = Math.max(2, Math.min(4, Math.round(spline.totalLength / 220)));
  const apart = spline.totalLength / (wanted + 2.5);
  const pads = [];
  const lay = (limit, most) => {
    for (const { spot, bendAhead } of spots) {
      if (pads.length >= most) return;
      if (bendAhead <= limit && !pads.some((pad) => isNear(spline, spot.s, pad.s, apart))) pads.push(spot);
    }
  };
  for (const limit of STRAIGHT_ENOUGH) lay(limit, wanted);
  lay(Infinity, 2);
  return pads.sort((a, b) => a.s - b.s).map(({ s, lateral, x, z, heading }) => ({ s, lateral, x, z, heading }));
}

// Everyone rolling over a strip gets its push once per crossing.
export function stepBoostPads(pads, racers, spline) {
  const events = [];
  for (const racer of racers) {
    const pad = pads.find(
      ({ s, lateral }) =>
        isNear(spline, racer.trackS, s, BOOST_PAD.length / 2) && Math.abs(racer.lateralOffset - lateral) < BOOST_PAD.width / 2 + 0.5
    );
    if (pad && pad !== racer.onPad && !racer.finished && !(racer.spinTimer > 0) && racer.push.mode === 'seated') {
      applyBoost(racer.drift, BOOST_PAD.boostSec, BOOST_PAD.boostSpeed);
      events.push({ type: 'boost-pad', racerId: racer.id, isPlayer: racer.isPlayer, x: pad.x, z: pad.z });
    }
    racer.onPad = pad ?? null;
  }
  return events;
}
