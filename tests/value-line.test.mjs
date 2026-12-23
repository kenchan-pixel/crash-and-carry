// The VALUE LINE on every track, in both directions: a few strips a lap, each at the dearest good of its row, and
// never on top of anything else on the floor.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { expressLanesOf } from '../game/src/express-lane.js';
import { placeInLane } from '../game/src/ramp-jump.js';
import { BOOST_PAD, GOODS_CATALOG } from '../game/src/tuning.js';
import { VALUE_LINE, valueLinesOf, valueSideAt } from '../game/src/value-line.js';

const layouts = CIRCUIT_LIST.flatMap(({ id }) =>
  [false, true].map((reverse) => ({ label: `${id}${reverse ? ' reversed' : ''}`, circuit: createCircuit(id, { reverse }) }))
);

// Every metre of every strip, with how far a place or a stretch of the lap is from it.
function eachMetre(check) {
  for (const { label, circuit } of layouts) {
    const { spline } = circuit;
    for (const { startS, length, lateral } of valueLinesOf(circuit)) {
      for (let along = 0; along <= length; along += 1) {
        const s = spline.wrapS(startS + along);
        const metresFrom = (place) => Math.abs(spline.signedDeltaS(s, place));
        const isIn = (from, to) => spline.wrapS(s - from) < spline.wrapS(to - from);
        check({ label: `${label} at ${s.toFixed(0)} m`, circuit, s, lateral, metresFrom, isIn });
      }
    }
  }
}

test('two to four strips a lap, apart from each other, each leading to the dearest good of its row', () => {
  for (const { label, circuit } of layouts) {
    const strips = valueLinesOf(circuit);
    const { spline, goodsPlacements } = circuit;
    assert.ok(strips.length >= 2 && strips.length <= 4, `${label}: ${strips.length} strips`);
    strips.forEach(({ startS, length, s, lateral }, i) => {
      const ahead = spline.wrapS(s - startS);
      assert.ok(ahead >= 12 && ahead < length, `${label}: the good is ${ahead.toFixed(1)} m along a strip of ${length.toFixed(1)} m`);
      const priceOf = ({ goodId, golden }) => GOODS_CATALOG[goodId].price * (golden ? 2 : 1);
      const row = goodsPlacements.filter((good) => Math.abs(spline.signedDeltaS(s, good.s)) < 4);
      const dearest = Math.max(...row.map(priceOf));
      assert.ok(row.some((good) => priceOf(good) === dearest && Math.abs(good.lateral - lateral) < 0.01), `${label}: not at the dearest good`);
      const next = strips[(i + 1) % strips.length];
      assert.ok(spline.wrapS(next.startS - startS) > length + 20, `${label}: two strips run into each other`);
    });
  }
});

test('a strip stays inside the painted border and off the start, the lanes and the boost strips', () => {
  eachMetre(({ label, circuit, s, lateral, metresFrom, isIn }) => {
    const { spline, totalLength } = circuit;
    const { x, z, halfWidth } = spline.pointAt(s, lateral);
    assert.ok(Math.abs(lateral) + VALUE_LINE.halfWidth < halfWidth - 0.7, `${label}: over the border`);
    assert.ok(!isIn(totalLength - 30, 20), `${label}: on the start grid`);
    for (const lane of expressLanesOf(circuit)) assert.ok(placeInLane(lane, x, z).off > lane.halfWidth + VALUE_LINE.halfWidth, `${label}: in EXPRESS`);
    for (const pad of circuit.boostPads) assert.ok(metresFrom(pad.s) > BOOST_PAD.length / 2, `${label}: on a boost strip`);
  });
});

test('a strip keeps clear of ice, belts, forklifts, shutters and the pyramid', () => {
  eachMetre(({ label, circuit, lateral, metresFrom, isIn }) => {
    for (const patch of circuit.iceZones ?? []) {
      const isBeside = Math.abs(lateral - patch.lateral) >= patch.halfWidth + VALUE_LINE.halfWidth;
      assert.ok(isBeside || !isIn(patch.startS, patch.endS), `${label}: on ice`);
    }
    for (const belt of circuit.conveyorZones ?? []) assert.ok(!isIn(belt.startS, belt.endS), `${label}: on a belt`);
    for (const { s } of [...(circuit.forkliftCrossings ?? []), ...(circuit.shutterGates ?? [])]) assert.ok(metresFrom(s) > 4, `${label}: under a gate`);
    if (circuit.watermelonPyramid) assert.ok(metresFrom(circuit.watermelonPyramid.s) > 5, `${label}: at the pyramid`);
  });
});

test('the side to keep to is known on a strip and nowhere else', () => {
  const circuit = createCircuit('cold-fish');
  const [strip] = valueLinesOf(circuit);
  assert.equal(valueSideAt(circuit, strip.startS + 5), strip.lateral);
  assert.equal(valueSideAt(circuit, strip.startS - 5), null);
  assert.equal(valueLinesOf(circuit), valueLinesOf(circuit), 'worked out once per circuit');
});
