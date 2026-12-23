// The jump in the EXPRESS lanes: who may fly, that everyone comes down again, and that no cart is ever seen to
// snap from one place to another.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { computeCartUpgradeMods } from '../game/src/cart-upgrades.js';
import { computeLoadPerformance, getBasketLoad, pushBasketItem } from '../game/src/cart-load.js';
import { evaluateExpressLane, expressLanesOf } from '../game/src/express-lane.js';
import { CART, EXPRESS_LANE, RAMP } from '../game/src/physics-tuning.js';
import { fileRaceResult } from '../game/src/race-results.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { flightOver, heightInLane, pointInLane, rampOf } from '../game/src/ramp-jump.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';

const DT = 1 / 60;
const everyLayout = CIRCUIT_LIST.flatMap(({ id }) => [false, true].map((reverse) => createCircuit(id, { reverse })));

// A cart in front of the gate of the first lane, pointing into it.
function cartAtGate(speed, goods = []) {
  const circuit = createCircuit('loading-bay');
  const { player } = createRaceSimulation(circuit, { seed: 5 }).state;
  const [lane] = expressLanesOf(circuit);
  const at = pointInLane(lane, rampOf(lane).gateAt - 1);
  Object.assign(player, { x: at.x, z: at.z, heading: at.heading, speed });
  goods.forEach((goodId, i) => pushBasketItem(player.basket, { uid: `test-${i}`, goodId, golden: false }));
  const news = [];
  const drive = (ticks, input = {}) => {
    for (let i = 0; i < ticks; i++) {
      player.x += Math.sin(player.heading) * player.speed * DT;
      player.z += Math.cos(player.heading) * player.speed * DT;
      const { trackS } = player;
      const { s, lateral } = circuit.spline.projectPoint(player.x, player.z, trackS);
      Object.assign(player, { trackS: s, lateralOffset: lateral });
      const { hitBarrier, jump } = evaluateExpressLane(player, circuit, DT, input);
      if (hitBarrier) news.push('barrier');
      if (jump) news.push(jump.type);
    }
  };
  return { player, lane, news, drive };
}

test('every EXPRESS lane has room for the ramp, the flight and a run-out before the road', () => {
  for (const circuit of everyLayout) {
    for (const lane of expressLanesOf(circuit)) {
      const { landAt } = rampOf(lane);
      const { entryPos, midPos, exitPos } = lane;
      const length = Math.hypot(midPos.x - entryPos.x, midPos.z - entryPos.z) + Math.hypot(exitPos.x - midPos.x, exitPos.z - midPos.z);
      assert.ok(length - landAt > 12, `${circuit.id}: ${length - landAt} m after the landing`);
      for (const along of [rampOf(lane).footAt, landAt]) {
        const at = pointInLane(lane, along);
        const { lateral, frame } = circuit.spline.projectPoint(at.x, at.z);
        assert.ok(Math.abs(lateral) > frame.halfWidth, `${circuit.id}: the jump reaches into the road`);
      }
    }
  }
});

test('the ramp and the flight join without a step', () => {
  const [lane] = expressLanesOf(createCircuit('fresh-hall'));
  const ramp = rampOf(lane);
  for (const along of [ramp.footAt, ramp.lipAt, ramp.landAt]) {
    assert.ok(Math.abs(heightInLane(ramp, along - 0.01) - heightInLane(ramp, along + 0.01)) < 0.05, `at ${along}`);
  }
  const top = pointInLane(lane, ramp.lipAt + RAMP.flight / 2);
  assert.ok(flightOver([lane], top.x, top.z).height > 2.5);
  assert.equal(flightOver([lane], lane.entryPos.x, lane.entryPos.z).height, 0);
});

test('a light cart flies and lands on a boost, and a stunt makes the boost stronger', () => {
  const plain = cartAtGate(24);
  plain.drive(100);
  assert.deepEqual(plain.news, ['jump', 'landing']);
  assert.equal(plain.player.height, 0);
  const plainBoost = plain.player.drift.boosts[0].speed;

  const showy = cartAtGate(24);
  showy.drive(40);
  assert.ok(showy.player.isFlying);
  showy.drive(1, { hopTap: true });
  showy.drive(60, { hopTap: true });
  assert.deepEqual(showy.news, ['jump', 'stunt', 'landing']);
  assert.ok(showy.player.drift.boosts[0].speed > plainBoost);
});

test('a cart that crawls up to the ramp still clears the pile', () => {
  const slow = cartAtGate(3);
  slow.drive(240);
  assert.deepEqual(slow.news, ['jump', 'landing']);
});

test('a heavy cart is held at the barrier and pushed back, not carried', () => {
  const heavy = cartAtGate(24, ['tv', 'turkey']);
  assert.ok(getBasketLoad(heavy.player.basket) > EXPRESS_LANE.maxLoad);
  const { x, z } = heavy.player;
  heavy.drive(1);
  assert.ok(heavy.news.includes('barrier'));
  assert.ok(Math.hypot(heavy.player.x - x, heavy.player.z - z) < 1.5);
  assert.equal(heavy.player.isFlying, false);
});

test('what lands in the basket behind the gate does not throw the cart out of the lane', () => {
  const lucky = cartAtGate(24);
  lucky.drive(40);
  assert.ok(lucky.player.isFlying);
  for (const [i, goodId] of ['tv', 'turkey'].entries()) pushBasketItem(lucky.player.basket, { uid: `late-${i}`, goodId, golden: false });
  lucky.drive(60);
  assert.deepEqual(lucky.news, ['jump', 'landing']);
});

test('in whole races everyone who takes off lands, and nobody ever snaps to another place', () => {
  let jumps = 0;
  for (const [i, circuit] of everyLayout.entries()) {
    const sim = createRaceSimulation(circuit, { seed: 40 + i });
    const pressKeys = createScriptedInputProvider(i % 2 ? 'express' : 'finish');
    const inTheAir = new Set();
    sim.startRace();
    for (let tick = 0; tick < 60 * 200 && !sim.state.player.finished; tick++) {
      const before = sim.state.racers.map(({ x, z, unstickCount, finished }) => ({ x, z, unstickCount, finished }));
      const events = sim.step(pressKeys(sim), DT);
      if (sim.state.player.finished) break;
      sim.state.racers.forEach((racer, n) => {
        if (before[n].finished || racer.unstickCount !== before[n].unstickCount) return;
        const moved = Math.hypot(racer.x - before[n].x, racer.z - before[n].z);
        // its own speed, a ram and carts leaning on it, and the shelf
        assert.ok(moved < (Math.abs(racer.speed) + 12) * DT + CART.wallPushPerTick + 0.6, `${circuit.id} seed ${40 + i}: ${racer.id} moved ${moved} m`);
      });
      for (const { type, racerId } of events) {
        if (type === 'jump') {
          assert.ok(!inTheAir.has(racerId));
          inTheAir.add(racerId);
          jumps += 1;
        } else if (type === 'landing') assert.ok(inTheAir.delete(racerId));
      }
    }
    for (const { id, isFlying } of sim.state.racers) assert.equal(inTheAir.has(id), isFlying, `${circuit.id}: ${id}`);
    assert.ok(sim.checkConservation().balanced);
  }
  assert.ok(jumps > 40, `${jumps} jumps`);
});

test('a full bigger basket is no slower than a full standard one', () => {
  const { basketCapacity, weightShare } = computeCartUpgradeMods({ basket: 3 });
  assert.equal(basketCapacity, 23);
  assert.ok(Math.abs(computeLoadPerformance(basketCapacity * weightShare).topSpeed - computeLoadPerformance(CART.loadCap).topSpeed) < 1e-9);
});

test('a basket that was sent home before the till sets no record', () => {
  const file = (outAfterLap) => {
    let saved = null;
    const rec = { rank: 6, totalDue: 192, totalStamps: 0, timedOut: false, outAfterLap, standings: [] };
    fileRaceResult({ getReceiptData: () => rec }, { loadProgress: () => ({ bestTotalDue: 80 }), saveProgress: (patch) => { saved = patch; } }, false);
    return saved.bestTotalDue;
  };
  assert.equal(file(3), 80);
  assert.equal(file(null), 192);
});
