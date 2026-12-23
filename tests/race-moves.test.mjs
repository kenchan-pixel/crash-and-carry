// The moves of a race besides steering: fizz, slipstream, ramming, swapping and bowling goods, offer strips,
// and shelves that fill up again.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCircuit } from '../game/src/circuits/index.js';
import { pushBasketItem } from '../game/src/cart-load.js';
import { applyBoost } from '../game/src/drift-boost.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { racingLineOf } from '../game/src/racing-line.js';
import { createTimeTrial } from '../game/src/time-trial.js';
import { BOOST_PAD, FIZZ, SHELF_REFILL_SEC, SIM } from '../game/src/tuning.js';

const COAST = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false });
const DRIVE = Object.freeze({ ...COAST, throttle: 1 });
const TRACKS = ['fresh-hall', 'frozen-vault', 'loading-bay', 'closing-bell'].flatMap((id) => [[id, false], [id, true]]);

// Two carts alone in the aisle, both in the saddle, the player `gap` metres behind the rival.
function twoCarts({ gap = 8, side = 0, speed = 20, goods = [] } = {}) {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 5 });
  const { state } = sim;
  const { player, circuit } = state;
  const rival = state.racers.find((racer) => !racer.isPlayer);
  state.racers.splice(0, 8, rival, player);
  state.phase = 'racing';
  // Bare shelves, so that nobody picks anything up on the way
  state.stock.items.length = 0;
  state.stock.initialCount = goods.length;
  const put = (racer, s, lateral) => {
    const { x, z, heading } = circuit.spline.pointAt(s, lateral);
    Object.assign(racer, { x, z, heading, speed, trackS: s, lateralOffset: lateral, totalProgress: s });
    racer.push.mode = 'seated';
  };
  put(player, 20, side);
  put(rival, 20 + gap, 0);
  for (const [i, goodId] of goods.entries()) pushBasketItem(rival.basket, { uid: `own-${i}`, goodId });
  return { sim, state, player, rival };
}

const run = (sim, ticks, input = DRIVE) => Array.from({ length: ticks }, () => sim.step(input)).flat();

test('a full third of the bottle is one boost, and an empty bottle only says so', () => {
  const { sim, player } = twoCarts({ gap: 60 });
  assert.equal(player.fizz, FIZZ.atStart);
  const pop = sim.step({ ...DRIVE, boostTap: true });
  assert.equal(pop.filter(({ type }) => type === 'fizz-boost').length, 1);
  assert.ok(player.fizz < 0.01);
  assert.equal(player.drift.boostBonus, FIZZ.boostSpeed);
  assert.ok(sim.step({ ...DRIVE, boostTap: true }).some(({ type, isPlayer }) => type === 'fizz-empty' && isPlayer));
  run(sim, 60);
  assert.ok(player.speed > 34, `boost reaches ${player.speed}`);
});

test('the bottle fills by itself, faster for the last cart than for the leader, and never over the brim', () => {
  const { sim, state, player, rival } = twoCarts({ gap: 60 });
  player.fizz = rival.fizz = 0;
  run(sim, 60, COAST);
  assert.ok(Math.abs(player.fizz - FIZZ.lastPerSec) < 0.01, `last: ${player.fizz}`);
  assert.ok(Math.abs(rival.fizz - FIZZ.leaderPerSec) < 0.01, `leader: ${rival.fizz}`);
  player.fizz = 2.99;
  state.eventsQueue = [];
  run(sim, 120, COAST);
  assert.equal(player.fizz, FIZZ.most);
});

test('tucked in behind a cart the pull builds up within half a second, beside it there is none', () => {
  const follow = (side) => {
    const { sim, state, player, rival } = twoCarts({ gap: 9, side });
    const events = [];
    for (let tick = 0; tick < 32; tick++) {
      const { x, z, heading } = state.circuit.spline.pointAt(player.trackS + 9, player.lateralOffset - side);
      Object.assign(rival, { x, z, heading, speed: 20 });
      events.push(...sim.step(DRIVE));
    }
    return { pull: player.slipstream, felt: events.filter(({ type, isPlayer }) => type === 'slipstream' && isPlayer).length };
  };
  assert.deepEqual(follow(0), { pull: 1, felt: 1 });
  assert.deepEqual(follow(4), { pull: 0, felt: 0 });
});

test('a ram on a boost knocks exactly the top good onto the floor and nobody spins', () => {
  const { sim, state, player, rival } = twoCarts({ gap: 3.5, goods: ['tp', 'oil', 'watermelon'] });
  applyBoost(player.drift, 1.5, 9);
  const rams = run(sim, 40).filter(({ type }) => type === 'ram');
  assert.equal(rams.length, 1, 'one ram, then a rest');
  assert.deepEqual([rams[0].attackerId, rams[0].racerId, rams[0].goodId, rams[0].byPlayer, rams[0].isPlayer], ['kit', rival.id, 'watermelon', true, false]);
  assert.equal(rival.spinTimer, 0);
  const everywhere = [...rival.basket.items, ...player.basket.items, ...state.droppedGoods].map(({ uid }) => uid).sort();
  assert.deepEqual(everywhere, ['own-0', 'own-1', 'own-2']);
  assert.equal(sim.checkConservation().balanced, true);
  assert.ok(player.fizz >= FIZZ.atStart + FIZZ.landedHit);
});

test('without a boost carts only lean on each other', () => {
  const { sim, rival } = twoCarts({ gap: 3.5, goods: ['oil'] });
  rival.speed = 10;
  assert.equal(run(sim, 40).filter(({ type }) => type === 'ram').length, 0);
});

test('a swap puts the top good at the bottom, so every good comes round to the top', () => {
  const { sim, player } = twoCarts({ gap: 60 });
  for (const goodId of ['tp', 'oil', 'soda']) pushBasketItem(player.basket, { uid: goodId, goodId });
  const tops = Array.from({ length: 3 }, () => sim.step({ ...COAST, swapTap: true }).find(({ type }) => type === 'goods-swapped').goodId);
  assert.deepEqual(tops, ['oil', 'tp', 'soda']);
  assert.deepEqual(player.basket.items.map(({ uid }) => uid), ['tp', 'oil', 'soda']);
});

test('a melon thrown with the brake held rolls backwards, one without rolls ahead', () => {
  for (const [aimBack, way] of [[true, -1], [false, 1]]) {
    const { sim, state, player } = twoCarts({ gap: 60 });
    pushBasketItem(player.basket, { uid: 'm', goodId: 'watermelon' });
    const { heading } = player;
    const thrown = sim.step({ ...COAST, useItem: true, aimBack }).find(({ type }) => type === 'item-used');
    const [{ vx, vz }] = state.itemWorld.projectiles;
    assert.equal(Math.sign(vx * Math.sin(heading) + vz * Math.cos(heading)), way);
    assert.equal(thrown.behind, aimBack);
  }
});

test('an emptied spot is stocked again after ten seconds, never golden, and the count still balances', () => {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 11, houseRules: createTimeTrial() });
  const { state } = sim;
  while (state.phase !== 'racing') sim.step(COAST);
  const spot = state.stock.items.find(({ golden }) => golden);
  const { uid, goodId } = spot;
  spot.taken = true;
  pushBasketItem(state.player.basket, spot);
  const heard = run(sim, Math.ceil((SHELF_REFILL_SEC + 0.1) / SIM.fixedDt), COAST).filter(({ type }) => type === 'restock');
  assert.equal(heard.length, 1);
  assert.equal(heard[0].goodId, goodId);
  assert.notEqual(spot.uid, uid);
  assert.deepEqual([spot.taken, spot.golden], [false, false]);
  assert.equal(sim.checkConservation().balanced, true);
});

test('every circuit has two to four offer strips, clear of lanes, crossings, the grid and the fast line', () => {
  for (const [id, reverse] of TRACKS) {
    const circuit = createCircuit(id, { reverse });
    createRaceSimulation(circuit, { seed: 1 });
    const { spline, boostPads } = circuit;
    const name = `${id}${reverse ? ' reversed' : ''}`;
    assert.ok(boostPads.length >= 2 && boostPads.length <= 4, `${name}: ${boostPads.length} strips`);
    for (const { s, lateral } of boostPads) {
      const { halfWidth } = spline.sampleAtS(s);
      assert.ok(Math.abs(lateral) + BOOST_PAD.width / 2 < halfWidth, `${name}: strip at ${s} runs under a shelf`);
      assert.ok(Math.abs(lateral - racingLineOf(spline).sideAt(s)) >= BOOST_PAD.offLine, `${name}: strip at ${s} lies on the fast line`);
      assert.ok(s > 30 && s < spline.totalLength - 28, `${name}: strip at ${s} is on the grid`);
      for (const crossing of circuit.forkliftCrossings ?? []) assert.ok(Math.abs(spline.signedDeltaS(s, crossing.s)) >= 18, `${name}: forklift`);
      for (const pos of ['entryPos', 'midPos', 'exitPos']) {
        const at = circuit.expressLane?.[pos];
        const pad = spline.pointAt(s, lateral);
        if (at) assert.ok(Math.hypot(at.x - pad.x, at.z - pad.z) > circuit.expressLane.halfWidth + 4, `${name}: express lane`);
      }
    }
  }
});

test('driving over an offer strip pushes a cart once per crossing', () => {
  const { sim, state, player } = twoCarts({ gap: 60 });
  const [pad] = state.circuit.boostPads;
  Object.assign(player, { ...state.circuit.spline.pointAt(pad.s - 8, pad.lateral), trackS: pad.s - 8, speed: 20 });
  const pushes = run(sim, 50).filter(({ type, isPlayer }) => type === 'boost-pad' && isPlayer);
  assert.equal(pushes.length, 1);
  assert.ok(player.speed > 30);
});
