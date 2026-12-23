// The gate every track must pass, in both directions, before it may open: sound geometry, goods in reach,
// an EXPRESS lane that pays, and full races of eight carts in which nobody gets stuck.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { DEPARTMENTS } from '../game/src/circuits/departments.js';
import { expressLanesOf } from '../game/src/express-lane.js';
import { CART, GOODS_CATALOG } from '../game/src/tuning.js';
import { runRaces } from './race-balance.mjs';

// The four oldest circuits were drawn by hand: they bend tighter in places, and carry more goods.
// Everything that has to move when the carts' handling changes stands here.
const LIMITS = {
  lapSec: [18, 42],
  stuckCarts: 0, // per race
  bendRadius: 12, // metres, middle of the road
  bendRadiusOldest: 7,
  lapMetres: [480, 960],
  aisleGap: 9, // metres between the edges of two roads
  gridBend: 0.4, // radians, from the last grid slot to 25 m past the line
  goodsLoad: [70, 130],
  goodsLoadOldest: [70, 160],
  laneSaves: 10, // metres
  laneShare: 0.25, // of the lap: a longer lane would skip a lap checkpoint
};
const RACES_PER_LAYOUT = Number(process.env.GATE_RACES ?? 2);
const NOT_NEIGHBOURS = 60; // metres along the lap

const angleBetween = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const isWithin = (value, [least, most]) => value >= least && value <= most;
const isOldest = ({ id, departmentId }) => id === departmentId;

const layouts = CIRCUIT_LIST.flatMap(({ id }) =>
  [false, true].map((reverse) => ({ label: `${id}${reverse ? ' reversed' : ''}`, circuit: createCircuit(id, { reverse }) }))
);
function onEveryLayout(name, check) {
  test(name, () => {
    for (const { label, circuit } of layouts) check(circuit, label, circuit.spline);
  });
}

test('five tracks in each of the four departments, no name or shape used twice', () => {
  for (const { id } of DEPARTMENTS) assert.equal(CIRCUIT_LIST.filter(({ departmentId }) => departmentId === id).length, 5, id);
  for (const field of ['id', 'name', 'shape']) assert.equal(new Set(CIRCUIT_LIST.map((track) => track[field])).size, 20, field);
  for (const { id, lengthM } of CIRCUIT_LIST) assert.ok(Math.abs(createCircuit(id).totalLength - lengthM) < 2, `${id} is not ${lengthM} m long`);
});

onEveryLayout('the lap closes on itself without a step or a kink', ({ totalLength }, label, { samples }) => {
  const [first, last] = [samples[0], samples.at(-1)];
  assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < 3, `${label} has a gap at the line`);
  assert.ok(angleBetween(first.heading, last.heading) < 0.25, `${label} has a kink at the line`);
  assert.ok(isWithin(totalLength, LIMITS.lapMetres), `${label} is ${totalLength} m long`);
});

onEveryLayout('two stretches of road never come closer than their shelves need', ({ totalLength }, label, { samples }) => {
  for (const [i, a] of samples.entries()) {
    for (const b of samples.slice(i)) {
      const along = b.s - a.s;
      if (Math.min(along, totalLength - along) < NOT_NEIGHBOURS) continue;
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.halfWidth - b.halfWidth;
      assert.ok(gap >= LIMITS.aisleGap, `${label}: ${gap.toFixed(1)} m between ${a.s.toFixed(0)} m and ${b.s.toFixed(0)} m`);
    }
  }
});

onEveryLayout('no bend is tighter than a loaded cart can take', (circuit, label, spline) => {
  const limit = isOldest(circuit) ? LIMITS.bendRadiusOldest : LIMITS.bendRadius;
  for (const { s } of spline.samples) {
    const radius = 10 / angleBetween(spline.sampleAtS(s - 5).heading, spline.sampleAtS(s + 5).heading);
    assert.ok(radius >= limit, `${label}: radius ${radius.toFixed(1)} m at ${s.toFixed(0)} m`);
  }
});

onEveryLayout('eight carts line up and push off on a straight', ({ gridSlots, totalLength }, label, spline) => {
  assert.equal(gridSlots.length, 8);
  const lineUp = spline.sampleAtS(0).heading;
  for (let s = Math.min(...gridSlots.map((slot) => slot.s)) - totalLength; s < 25; s += 1) {
    assert.ok(angleBetween(spline.sampleAtS(s).heading, lineUp) < LIMITS.gridBend, `${label} bends at ${s.toFixed(0)} m`);
  }
});

onEveryLayout('the goods lie on the road, off the grid, with one golden good', (circuit, label, spline) => {
  const { goodsPlacements, gridSlots } = circuit;
  const load = goodsPlacements.reduce((sum, { goodId }) => sum + GOODS_CATALOG[goodId].weight, 0);
  assert.ok(isWithin(load, isOldest(circuit) ? LIMITS.goodsLoadOldest : LIMITS.goodsLoad), `${label} carries ${load} load of goods`);
  assert.equal(goodsPlacements.filter(({ golden }) => golden).length, 1, label);
  for (const { uid, x, z } of goodsPlacements) {
    const { lateral, frame } = spline.projectPoint(x, z);
    assert.ok(Math.abs(lateral) < frame.halfWidth - CART.radius, `${label}: ${uid} is out of reach`);
    for (const slot of gridSlots) assert.ok(Math.hypot(x - slot.x, z - slot.z) > 6, `${label}: ${uid} is on the grid`);
  }
});

onEveryLayout('every EXPRESS lane is shorter than the road, and its gate stands clear of it', (circuit, label, spline) => {
  const { totalLength } = circuit;
  for (const { startS, endS, savedMeters, gatePos } of expressLanesOf(circuit)) {
    assert.ok(startS > 20 && endS > startS && endS < totalLength - 20, `${label}: a lane must not cross the line`);
    assert.ok((endS - startS) / totalLength < LIMITS.laneShare, `${label}: a lane this long would skip a lap checkpoint`);
    assert.ok(savedMeters >= LIMITS.laneSaves, `${label}: a lane saves only ${savedMeters} m`);
    const { lateral, frame } = spline.projectPoint(gatePos.x, gatePos.z);
    assert.ok(Math.abs(lateral) > frame.halfWidth + 1.5, `${label}: a gate reaches into the road`);
  }
});

test('eight carts finish every layout: goods conserved, sane lap times, nobody stuck', async (t) => {
  const jobs = CIRCUIT_LIST.flatMap(({ id }) =>
    [false, true].flatMap((reverse) =>
      Array.from({ length: RACES_PER_LAYOUT }, (_, i) => ({ circuitId: id, reverse, seed: 1977 + i * 7 }))
    )
  );
  const races = await runRaces(jobs);
  for (const { id } of CIRCUIT_LIST) {
    const count = (reverse) => races.filter((race) => race.circuitId === id && race.reverse === reverse).reduce((sum, race) => sum + race.unsticks, 0);
    t.diagnostic(`${id}: stuck ${count(false)} times forward, ${count(true)} reversed`);
  }
  for (const race of races) {
    const label = `${race.circuitId}${race.reverse ? ' reversed' : ''}, seed ${race.seed}`;
    assert.ok(race.finished && race.playerFinishSec, `${label} never finished`);
    assert.ok(race.conserved, `${label} lost or doubled goods`);
    assert.ok(isWithin(race.playerLapSec, LIMITS.lapSec), `${label}: ${race.playerLapSec} s a lap`);
    assert.ok(race.unsticks <= LIMITS.stuckCarts, `${label}: carts got stuck ${race.unsticks} times`);
  }
});
