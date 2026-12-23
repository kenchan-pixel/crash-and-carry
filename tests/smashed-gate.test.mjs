// A road that changes: a heavy cart at speed opens an EXPRESS lane for the rest of the race, on every track and in
// both directions, and nobody gets stuck in what is left of it.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createDriverHands, driveToward } from '../game/src/cart-driver.js';
import { getBasketLoad, pushBasketItem } from '../game/src/cart-load.js';
import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { expressLanesOf } from '../game/src/express-lane.js';
import { SMASH } from '../game/src/physics-tuning.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { placeInLane, pointInLane } from '../game/src/ramp-jump.js';
import { isSmashed } from '../game/src/smashed-gate.js';

const TURKEYS = ['turkey', 'turkey', 'turkey', 'turkey'];

// The player alone on the track, just inside the mouth of a lane and driving down the middle of it.
function runLane(sim, lane, goods, speed) {
  const { state } = sim;
  const { player, circuit } = state;
  state.phase = 'racing';
  state.racers.splice(0, state.racers.length, player);
  player.basket.items.length = 0;
  goods.forEach((goodId, i) => pushBasketItem(player.basket, { uid: `test-${state.tick}-${i}`, goodId, golden: false }));
  const at = pointInLane(lane, 0);
  const { s, lateral } = circuit.spline.projectPoint(at.x, at.z);
  Object.assign(player, { x: at.x, z: at.z, heading: at.heading, speed, trackS: s, lateralOffset: lateral, slowTimer: 0, laneTaken: null, touchingWall: false });
  player.push.mode = 'seated';
  const hands = createDriverHands();
  const news = [];
  const legs = [[lane.entryPos, lane.midPos], [lane.midPos, lane.exitPos]];
  const length = legs.reduce((sum, [a, b]) => sum + Math.hypot(b.x - a.x, b.z - a.z), 0);
  let along = 0;
  for (let tick = 0; tick < 600 && along < length - 2; tick++) {
    along = placeInLane(lane, player.x, player.z).along;
    const aim = pointInLane(lane, Math.min(length, along + 9));
    const keys = driveToward({ x: aim.x, z: aim.z, isExpress: true }, player, circuit, hands, { drifts: 0 });
    for (const { type } of sim.step({ throttle: 1, brake: 0, steer: keys.steer, drift: false, useItem: false })) news.push(type);
    if (news.includes('express-blocked')) break;
  }
  return { news, along, length, player };
}

test('a full cart at speed opens every lane there is, and the next full cart drives straight through', () => {
  for (const { id } of CIRCUIT_LIST) {
    for (const reverse of [false, true]) {
      const circuit = createCircuit(id, { reverse });
      for (const [i, lane] of expressLanesOf(circuit).entries()) {
        const name = `${id}${reverse ? ' reversed' : ''}, lane ${i + 1}`;
        const sim = createRaceSimulation(circuit, { seed: 3 });
        const first = runLane(sim, lane, TURKEYS, 26);
        assert.ok(getBasketLoad(first.player.basket) >= SMASH.minLoad);
        assert.equal(first.news.filter((type) => type === 'gate-smashed').length, 1, name);
        assert.ok(isSmashed(sim.state.smashes, lane), name);
        assert.ok(first.along >= first.length - 2, `${name}: got ${first.along.toFixed(0)} of ${first.length.toFixed(0)} m`);
        const second = runLane(sim, lane, TURKEYS, 20);
        assert.ok(second.along >= second.length - 2, `${name}, second cart`);
        for (const type of ['gate-smashed', 'express-blocked', 'jump']) assert.ok(!second.news.includes(type), `${name}: ${type}`);
      }
    }
  }
});

test('too slow or not heavy enough, and the gate holds; a new race has every gate standing', () => {
  const circuit = createCircuit('fresh-hall');
  const [lane] = expressLanesOf(circuit);
  const tryIt = (goods, speed) => {
    const sim = createRaceSimulation(circuit, { seed: 3 });
    assert.equal(sim.state.smashes.size, 0);
    return runLane(sim, lane, goods, speed).news;
  };
  assert.ok(!tryIt(['turkey', 'turkey'], 26).includes('gate-smashed'));
  assert.ok(!tryIt(TURKEYS, 4).includes('gate-smashed'));
  assert.ok(tryIt(TURKEYS, 26).includes('gate-smashed'));
});

test('a light cart still flies while the gate stands, and drives flat once it is down', () => {
  const circuit = createCircuit('loading-bay');
  const [lane] = expressLanesOf(circuit);
  const sim = createRaceSimulation(circuit, { seed: 3 });
  assert.ok(runLane(sim, lane, [], 26).news.includes('jump'));
  assert.ok(runLane(sim, lane, TURKEYS, 26).news.includes('gate-smashed'));
  assert.ok(!runLane(sim, lane, [], 26).news.includes('jump'));
});
