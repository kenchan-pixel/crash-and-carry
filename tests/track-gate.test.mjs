// The gate every track must pass, in both directions, before it may open: sound geometry, goods in reach,
// an EXPRESS lane that pays, and full races of eight carts in which nobody gets stuck.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CIRCUIT_LIST, SHORTCUT_COUNT, createCircuit } from '../game/src/circuits/index.js';
import { DEPARTMENTS } from '../game/src/circuits/departments.js';
import { expressLanesOf } from '../game/src/express-lane.js';
import { layBoostPads } from '../game/src/boost-pads.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { createTimeTrial } from '../game/src/time-trial.js';
import { CART, GOODS_CATALOG, SIM } from '../game/src/tuning.js';
import { runRaces } from './race-balance.mjs';

// Everything that has to move when the carts' handling changes stands here.
const LIMITS = {
  cleanLapSec: [24, 45], // alone, with goods in the basket
  raceLapSec: [21, 45], // boosts, tows and EXPRESS lanes make a race faster
  flatOutSec: 3, // a stretch without brake or drift; every lap has two of them
  bendSpeed: 12, // m/s, the slowest a clean lap may get in a bend
  stuckCarts: 0, // per race
  bendRadius: 14, // metres, middle of the road: a drift takes it at close to full speed
  lapMetres: [650, 1050],
  aisleGap: 13, // metres between the edges of two roads
  gridBend: 0.4, // radians, from the last grid slot to 25 m past the line
  goodsLoad: [70, 190],
  goodsLoadOldest: [70, 190], // the four oldest circuits carry more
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

onEveryLayout('two stretches of road never come closer than their shelves need', ({ totalLength }, label, spline) => {
  const samples = spline.samples.filter((sample, i) => i % 2 === 0);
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
  for (const { s } of spline.samples) {
    const radius = 10 / angleBetween(spline.sampleAtS(s - 5).heading, spline.sampleAtS(s + 5).heading);
    assert.ok(radius >= LIMITS.bendRadius, `${label}: radius ${radius.toFixed(1)} m at ${s.toFixed(0)} m`);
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

onEveryLayout('the offer strips keep off the grid, the ice, the shutters and the EXPRESS lanes', (circuit, label, spline) => {
  const { gridSlots, iceZones = [], shutterGates = [] } = circuit;
  const strips = layBoostPads(circuit);
  assert.ok(isWithin(strips.length, [2, 4]), `${label} has ${strips.length} strips`);
  for (const { s, x, z } of strips) {
    const place = `${label}: the strip at ${s.toFixed(0)} m`;
    for (const slot of gridSlots) assert.ok(Math.hypot(x - slot.x, z - slot.z) > 6, `${place} is on the grid`);
    assert.ok(!iceZones.some(({ startS, endS }) => s > startS - 6 && s < endS), `${place} is on ice`);
    assert.ok(!shutterGates.some((gate) => Math.abs(spline.signedDeltaS(gate.s, s)) < 8), `${place} is under a shutter`);
    for (const { entryPos, exitPos } of expressLanesOf(circuit)) {
      for (const door of [entryPos, exitPos]) assert.ok(Math.hypot(x - door.x, z - door.z) > 5, `${place} is in a lane's door`);
    }
  }
});

// Lap two of a time trial, driven by the replay shopper: how long it takes, where it is slowest, and how many
// non-overlapping 3 s flat-out stretches fit on the circular lap (merging any single straight that spans the line).
function driveCleanLap(circuit) {
  const sim = createRaceSimulation(circuit, { seed: 1977, houseRules: createTimeTrial() });
  const pressKeys = createScriptedInputProvider('finish');
  const { player } = sim.state;
  const flatTicks = [];
  let [slowest, recovering] = [Infinity, 0];
  while (sim.state.phase !== 'finished' && sim.state.tick < 60 * 200) {
    const keys = pressKeys(sim);
    sim.step(keys, SIM.fixedDt);
    if (player.lap !== 2) continue;
    flatTicks.push(keys.throttle > 0 && !keys.brake && !player.drift.active);
    if (player.spinTimer > 0 || player.slowTimer > 0 || player.push.mode !== 'seated') recovering = 1.5;
    else recovering -= SIM.fixedDt;
    if (recovering <= 0) slowest = Math.min(slowest, player.speed);
  }
  const runs = [];
  let current = 0;
  for (const ok of flatTicks) {
    if (ok) current += 1;
    else if (current > 0) {
      runs.push(current);
      current = 0;
    }
  }
  if (current > 0) runs.push(current);
  // Merge once across the start/finish line if the same straight runs through it (never double-counting any tick).
  if (runs.length > 1 && flatTicks[0] && flatTicks[flatTicks.length - 1]) {
    runs[0] += runs.pop();
  }
  const needTicks = Math.round(LIMITS.flatOutSec / SIM.fixedDt);
  const straights = runs.reduce((sum, len) => sum + Math.floor(len / needTicks), 0);
  return { straights, slowest, lapSec: sim.getReceiptData().trial.lapTimes[1] };
}

onEveryLayout('a clean lap has room to run flat out and never comes to a stop', (circuit, label) => {
  const { straights, slowest, lapSec } = driveCleanLap(circuit);
  assert.ok(isWithin(lapSec, LIMITS.cleanLapSec), `${label}: a clean lap takes ${lapSec.toFixed(1)} s`);
  assert.ok(straights >= 2, `${label}: flat out for ${LIMITS.flatOutSec} s only ${straights} times a lap`);
  assert.ok(slowest > LIMITS.bendSpeed, `${label}: down to ${slowest.toFixed(1)} m/s`);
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
    assert.ok(isWithin(race.playerLapSec, LIMITS.raceLapSec), `${label}: ${race.playerLapSec} s a lap`);
    assert.ok(race.unsticks <= LIMITS.stuckCarts, `${label}: carts got stuck ${race.unsticks} times`);
  }
});

test('the number of short cuts printed on the flyer is the number there are', () => {
  assert.equal(SHORTCUT_COUNT, CIRCUIT_LIST.reduce((sum, { id }) => sum + expressLanesOf(createCircuit(id)).length, 0));
});
