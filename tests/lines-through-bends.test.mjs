// The rubbered line on the floor must tell the truth: it lies through the bends of every layout, in the order of
// the lap, touches the inside at each apex, and leaves the grid and the straights clean.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { racingLineOf } from '../game/src/racing-line.js';
import { linesThroughBends } from '../game/src/scenery/lines-through-bends.js';

const layouts = CIRCUIT_LIST.flatMap(({ id }) =>
  [false, true].map((reverse) => ({ label: `${id}${reverse ? ' reversed' : ''}`, circuit: createCircuit(id, { reverse }) }))
);

test('every layout has bends to learn, one after the other and never on top of each other', () => {
  for (const { label, circuit } of layouts) {
    const bends = linesThroughBends(circuit);
    assert.ok(bends.length >= 1, `${label} has no bend worth a line`);
    bends.forEach((bend, i) => {
      assert.ok(bend.startS < bend.apexS && bend.apexS < bend.endS, `${label}: bend ${i} is out of order`);
      const nextStart = bends[i + 1]?.startS ?? bends[0].startS + circuit.totalLength;
      assert.ok(bend.endS <= nextStart + 1e-6, `${label}: bend ${i} runs into the next one`);
    });
  }
});

test('the apex is where the line comes closest to the inside of its bend', () => {
  for (const { label, circuit } of layouts) {
    const line = racingLineOf(circuit.spline);
    for (const { startS, apexS, endS, side } of linesThroughBends(circuit)) {
      const inside = (s) => line.sideAt(s) * side;
      assert.ok(line.turnBetween(startS, 0, endS - startS) * side > 0.5, `${label}: the bend at ${apexS.toFixed(0)} m turns the wrong way`);
      assert.ok(inside(apexS) > inside(startS) - 0.35 && inside(apexS) > inside(endS) - 0.35, `${label}: no apex at ${apexS.toFixed(0)} m`);
    }
  }
});

test('a sweep too wide to brake for gets no line', () => {
  const radius = 200;
  const totalLength = Math.PI * 2 * radius;
  const spline = {
    totalLength,
    wrapS: (s) => ((s % totalLength) + totalLength) % totalLength,
    sampleAtS(s) {
      const [x, z] = [Math.sin(s / radius), Math.cos(s / radius)];
      return { x: x * radius, z: z * radius, rightX: x, rightZ: z, halfWidth: 8 };
    },
  };
  assert.deepEqual(linesThroughBends({ spline }), []);
});
