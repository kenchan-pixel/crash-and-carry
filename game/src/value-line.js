// The VALUE LINE: orange strips on the floor along the shelves with the dearest goods. It is the other choice
// besides the EXPRESS lane: longer, slower and worth more. Worked out from the goods, so every track has a few.

import { layBoostPads } from './boost-pads.js';
import { getGoodPrice } from './cart-load.js';
import { expressLanesOf } from './express-lane.js';
import { racingLineOf } from './racing-line.js';
import { placeInLane } from './ramp-jump.js';
import { BOOST_PAD } from './tuning.js';

// Metres. `before` and `after` are counted from the first and the last good of the row.
export const VALUE_LINE = Object.freeze({ halfWidth: 1.7, before: 18, after: 5 });

const ROW_REACH = 4; // goods closer together than this stand in one row
const LOOK_EVERY = 2;
const EDGE_ROOM = 0.8; // the painted border of the aisle stays free
const LANE_ROOM = 1.5;
const START_AREA = { from: -36, to: 26 };
const PAD_ROOM = BOOST_PAD.length / 2 + 4; // the boost strip and the words in front of it
const ICE_WARNING = { from: -41, to: -34, halfWidth: 2.7 }; // painted ahead of a patch, see frozen-vault-props.js
const LONGER_WAY = 25; // dollars a row on the outside of a bend counts extra: that is the line worth learning
const DEAR = 55; // dollars: rows without a good like that get a strip only where a lap has fewer than FEWEST
const [FEWEST, MOST] = [2, 4];

const lines = new WeakMap();

function rowsOf({ goodsPlacements }) {
  const rows = [];
  for (const good of [...goodsPlacements].sort((a, b) => a.s - b.s)) {
    const row = rows.at(-1);
    if (row && good.s - row.at(-1).s < ROW_REACH) row.push(good);
    else rows.push([good]);
  }
  return rows;
}

// True where anything else is painted on the floor or stands on it.
function isTaken(circuit, s, lateral) {
  const { spline, boostPads, watermelonPyramid, forkliftCrossings = [], shutterGates = [], conveyorZones = [], iceZones = [] } = circuit;
  const { x, z, halfWidth } = spline.pointAt(s, lateral);
  const isNear = (place, metres) => Math.abs(spline.signedDeltaS(place, spline.wrapS(s))) < metres;
  const isIn = (from, to) => spline.wrapS(s - from) < spline.wrapS(to - from);
  const isBeside = (middle, reach) => Math.abs(lateral - middle) < VALUE_LINE.halfWidth + reach;
  return (
    Math.abs(lateral) + VALUE_LINE.halfWidth > halfWidth - EDGE_ROOM ||
    isIn(START_AREA.from, START_AREA.to) ||
    expressLanesOf(circuit).some((lane) => placeInLane(lane, x, z).off < lane.halfWidth + VALUE_LINE.halfWidth + LANE_ROOM) ||
    boostPads.some((pad) => isNear(pad.s, PAD_ROOM)) ||
    forkliftCrossings.some((crossing) => isNear(crossing.s, 7)) ||
    shutterGates.some((gate) => isNear(gate.s, 5)) ||
    conveyorZones.some(({ startS, endS }) => isIn(startS - 2, endS + 2)) ||
    iceZones.some((patch) => isIn(patch.startS, patch.endS) && isBeside(patch.lateral, patch.halfWidth)) ||
    iceZones.some(({ startS }) => isIn(startS + ICE_WARNING.from, startS + ICE_WARNING.to) && isBeside(0, ICE_WARNING.halfWidth)) ||
    Boolean(watermelonPyramid && isNear(watermelonPyramid.s, 6))
  );
}

function stripBeside(circuit, row) {
  const { spline } = circuit;
  const dearest = row.reduce((best, good) => (getGoodPrice(good) > getGoodPrice(best) ? good : best));
  const { s, lateral } = dearest;
  const startS = spline.wrapS(row[0].s - VALUE_LINE.before);
  const length = VALUE_LINE.before + row.at(-1).s - row[0].s + VALUE_LINE.after;
  for (let along = 0; along <= length; along += LOOK_EVERY) if (isTaken(circuit, startS + along, lateral)) return null;
  const turn = racingLineOf(spline).turnBetween(startS, 0, length + 10);
  const isOutside = turn * lateral < 0 && Math.abs(turn) > 0.25;
  const price = getGoodPrice(dearest);
  return { startS, length, lateral, s, price, worth: price + (isOutside ? LONGER_WAY : 0) };
}

// [{ startS, length, lateral, s, price, worth }] in the order of the lap; `s` is where the dearest good stands.
export function valueLinesOf(circuit) {
  if (lines.has(circuit)) return lines.get(circuit);
  circuit.boostPads ??= layBoostPads(circuit);
  const { spline } = circuit;
  const wanted = Math.max(FEWEST, Math.min(MOST, Math.round(spline.totalLength / 240)));
  const apart = spline.totalLength / (wanted + 3);
  const strips = [];
  const offers = rowsOf(circuit).map((row) => stripBeside(circuit, row)).filter(Boolean);
  for (const offer of offers.sort((a, b) => b.worth - a.worth || a.s - b.s)) {
    const isClear = strips.every(({ s }) => Math.abs(spline.signedDeltaS(s, offer.s)) > apart);
    if (isClear && strips.length < (offer.price >= DEAR ? wanted : FEWEST)) strips.push(offer);
  }
  strips.sort((a, b) => a.s - b.s);
  lines.set(circuit, strips);
  return strips;
}

// Metres right of the middle of the strip at this place of the lap, or null where there is none.
export function valueSideAt(circuit, s) {
  const strip = valueLinesOf(circuit).find(({ startS, length }) => circuit.spline.wrapS(s - startS) < length);
  return strip ? strip.lateral : null;
}
