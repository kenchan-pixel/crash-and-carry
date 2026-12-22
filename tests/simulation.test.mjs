import test from 'node:test';
import assert from 'node:assert/strict';

import { CART, SIM, EXPRESS_LANE } from '../game/src/tuning.js';
import { createFreshHallCircuit } from '../game/src/circuits/01-fresh-hall.js';
import {
  createBasket,
  pushBasketItem,
  getBasketLoad,
  getBasketValue,
  computeLoadPerformance,
} from '../game/src/cart-load.js';
import { createSeededRandom } from '../game/src/seeded-random.js';
import { applySingleSpinHit } from '../game/src/bump-and-spin.js';
import {
  computeCheckoutMultiplier,
  computeTotalDue,
  sortFinalStandings,
  computeStampsEarned,
} from '../game/src/time-multiplier.js';
import { evaluateExpressLane } from '../game/src/express-lane.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';

test('basket load enforces 0..20 cap and exact speed/accel penalties', () => {
  const basket = createBasket(CART.loadCap);
  assert.equal(getBasketLoad(basket), 0);

  // Add 3 TVs (18 load) + 1 Oil (2 load) = 20 load
  assert.equal(pushBasketItem(basket, { uid: 'a', goodId: 'tv' }), true);
  assert.equal(pushBasketItem(basket, { uid: 'b', goodId: 'tv' }), true);
  assert.equal(pushBasketItem(basket, { uid: 'c', goodId: 'tv' }), true);
  assert.equal(pushBasketItem(basket, { uid: 'd', goodId: 'oil' }), true);
  assert.equal(getBasketLoad(basket), 20);
  assert.equal(getBasketValue(basket), 288);

  // Overflow item rejected cleanly
  assert.equal(pushBasketItem(basket, { uid: 'e', goodId: 'tp' }), false);
  assert.equal(getBasketLoad(basket), 20);

  const emptyPerf = computeLoadPerformance(0);
  const fullPerf = computeLoadPerformance(20);
  assert.equal(emptyPerf.zeroToTopSec, 2.4);
  assert.equal(fullPerf.zeroToTopSec, 3.4);
  assert.ok(Math.abs(fullPerf.topSpeed / emptyPerf.topSpeed - 0.94) < 1e-6);
});

test('three consecutive watermelons spin target exactly once and TV shield blocks hit', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 42 });
  const target = sim.state.player;
  pushBasketItem(target.basket, { uid: 'g1', goodId: 'watermelon' });
  pushBasketItem(target.basket, { uid: 'g2', goodId: 'soda' });

  const rng = createSeededRandom(99);
  const hit1 = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);
  const hit2 = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);
  const hit3 = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);

  assert.equal(hit1?.type, 'spin-hit');
  assert.equal(hit2, null);
  assert.equal(hit3, null);
  assert.equal(target.timesSpun, 1);
  assert.ok(sim.state.droppedGoods.length >= 1);

  // Shield absorption test
  target.spinTimer = 0;
  target.invulnTimer = 0;
  target.shieldActive = true;
  const blocked = applySingleSpinHit(target, 'olga', 'watermelon', sim.state.droppedGoods, circuit, rng);
  assert.equal(blocked?.type, 'shield-block');
  assert.equal(target.shieldActive, false);
  assert.equal(target.timesSpun, 1);
});

test('checkout multiplier & TOTAL DUE scoring + tie-break', () => {
  assert.equal(computeCheckoutMultiplier(0, true), 5);
  assert.equal(computeCheckoutMultiplier(0, false), 3);
  assert.equal(computeCheckoutMultiplier(1.0, false), 2.5);
  assert.equal(computeCheckoutMultiplier(2.0, false), 2.0);
  assert.equal(computeCheckoutMultiplier(10.0, false), 1.0);
  assert.equal(computeTotalDue(0, 5), 0);
  assert.equal(computeTotalDue(191, 5), 955);

  const sorted = sortFinalStandings([
    { id: 'late', totalDue: 300, finishTime: 108, goodsValue: 150 },
    { id: 'early', totalDue: 300, finishTime: 102, goodsValue: 100 },
  ]);
  assert.equal(sorted[0].id, 'early');
  assert.equal(computeStampsEarned(520, true), 4);
  assert.equal(computeStampsEarned(260, false), 2);
});

test('EXPRESS lane admits <=8 load and blocks >8 load', () => {
  const circuit = createFreshHallCircuit();
  const sim = createRaceSimulation(circuit, { seed: 7 });
  const r = sim.state.player;
  r.x = circuit.expressLane.gatePos.x;
  r.z = circuit.expressLane.gatePos.z;

  // Empty cart passes cleanly
  const pass = evaluateExpressLane(r, circuit);
  assert.equal(pass.inExpress, true);
  assert.equal(pass.hitBarrier, false);

  // Overweight cart (>8) hits barrier
  pushBasketItem(r.basket, { uid: 'tv1', goodId: 'tv' }); // 6
  pushBasketItem(r.basket, { uid: 'm1', goodId: 'watermelon' }); // +4 = 10 > 8
  assert.ok(getBasketLoad(r.basket) > EXPRESS_LANE.maxLoad);
  r.x = circuit.expressLane.gatePos.x;
  r.z = circuit.expressLane.gatePos.z;
  const blocked = evaluateExpressLane(r, circuit);
  assert.equal(blocked.hitBarrier, true);
  assert.equal(blocked.inExpress, false);
});

test('deterministic 2-run simulation matches identically and conserves every good', () => {
  const runOnce = () => {
    const circuit = createFreshHallCircuit();
    const sim = createRaceSimulation(circuit, { seed: 1977 });
    const driver = createScriptedInputProvider('cover');
    for (let i = 0; i < 1800; i++) {
      sim.step(driver(sim), SIM.fixedDt);
    }
    const cons = sim.checkConservation();
    assert.equal(cons.balanced, true, `Conservation mismatch: ${JSON.stringify(cons)}`);
    return {
      px: sim.state.player.x,
      pz: sim.state.player.z,
      ps: sim.state.player.speed,
      load: getBasketLoad(sim.state.player.basket),
      val: getBasketValue(sim.state.player.basket),
      rivals: sim.state.racers.map((r) => [r.id, Math.round(r.x * 100), Math.round(r.z * 100)]),
    };
  };

  const a = runOnce();
  const b = runOnce();
  assert.deepEqual(a, b);
});

test('full 3-lap headless bot race completes cleanly in ~95-130s with zero stuck carts', () => {
  const circuit = createFreshHallCircuit();
  assert.ok(
    circuit.totalLength >= 595 && circuit.totalLength <= 635,
    `Fresh Hall length ${circuit.totalLength} out of expected ~615m range`
  );

  const winners = new Set();
  for (let s = 1; s <= 6; s++) {
    const sim = createRaceSimulation(circuit, { seed: 1000 + s * 37 });
    const driver = createScriptedInputProvider(s % 2 === 0 ? 'cover' : 'finish');
    let ticks = 0;
    while (sim.state.phase !== 'finished' && ticks < 10800) {
      sim.step(driver(sim), SIM.fixedDt);
      ticks++;
    }
    assert.equal(sim.state.phase, 'finished', `Race seed ${s} did not finish within 180s`);
    assert.ok(
      sim.state.raceElapsedSec >= 75 && sim.state.raceElapsedSec <= 155,
      `Race time ${sim.state.raceElapsedSec.toFixed(1)}s out of sane 3-lap bounds`
    );
    const cons = sim.checkConservation();
    assert.equal(cons.balanced, true);
    const receipt = sim.getReceiptData();
    assert.equal(receipt.standings.length, 8);
    winners.add(receipt.standings[0].id);
  }
  assert.ok(winners.size >= 2, `Expected multiple winners across 6 seeds, got ${[...winners]}`);
});
