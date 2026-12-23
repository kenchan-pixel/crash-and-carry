import test from 'node:test';
import assert from 'node:assert/strict';

import { createCircuit, CIRCUIT_LIST } from '../game/src/circuits/index.js';
import { getBasketValue } from '../game/src/cart-load.js';
import { LAST_BASKET, cartsInDanger, createLastBasket, lowestBaskets } from '../game/src/last-basket.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createSeededRandom } from '../game/src/seeded-random.js';
import { createShelfStock, restockShelves, verifyGoodsConservation } from '../game/src/shelf-stock.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { createStoreMusic } from '../game/src/sound/store-music.js';
import { SIM } from '../game/src/tuning.js';

const LONGEST_RACE_TICKS = 60 * 300;
const PARKED = { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false };

function openRace(seed, circuitId = 'fresh-hall', reverse = false) {
  return createRaceSimulation(createCircuit(circuitId, { reverse }), { seed, houseRules: createLastBasket() });
}

function driveToTheEnd(sim, pressKeys = createScriptedInputProvider('finish')) {
  const counts = [];
  for (let i = 0; i < LONGEST_RACE_TICKS && sim.state.phase !== 'finished'; i++) {
    for (const event of sim.step(pressKeys(sim), SIM.fixedDt)) {
      if (event.type === 'baskets-counted') counts.push({ ...event, atSec: sim.state.raceElapsedSec });
    }
  }
  return counts;
}

function everyGoodUid({ stock, racers, lastBasket, droppedGoods }) {
  return [
    ...stock.items.filter((item) => !item.taken),
    ...[...racers, ...lastBasket.knockedOut].flatMap((racer) => racer.basket.items),
    ...droppedGoods,
  ].map((good) => good.uid);
}

test('100 seeded races over all departments settle with two survivors, eight places and balanced goods', () => {
  for (let i = 0; i < 100; i++) {
    const { id } = CIRCUIT_LIST[i % CIRCUIT_LIST.length];
    const sim = openRace(500 + i, id, i % 8 >= 4);
    driveToTheEnd(sim);
    const { state } = sim;
    const label = `race ${i} on ${id}`;
    assert.equal(state.phase, 'finished', label);
    assert.equal(state.racers.length, 2, label);
    assert.ok(state.racers.every((racer) => racer.finished && racer.finishTime > 0), label);
    assert.deepEqual(state.lastBasket.knockedOut.map((racer) => racer.outAfterLap), [1, 1, 2, 2, 3, 3], label);
    const goods = sim.checkConservation();
    assert.ok(goods.balanced, `${label}: ${goods.actualTotal} of ${goods.expectedTotal} goods`);
    const uids = everyGoodUid(state);
    assert.equal(new Set(uids).size, uids.length, `${label}: a good is in two places`);
    const { standings, rank } = sim.getReceiptData();
    assert.deepEqual(standings.map((row) => row.rank), [1, 2, 3, 4, 5, 6, 7, 8], label);
    assert.equal(new Set(standings.map((row) => row.id)).size, 8, label);
    assert.ok(standings[0].totalDue >= standings[1].totalDue, label);
    assert.equal(standings[rank - 1].isPlayer, true, label);
    assert.equal(sim.getHudSnapshot().rank, rank, label);
  }
});

test('the same seed gives the same race', () => {
  const [a, b] = [openRace(77), openRace(77)];
  assert.deepEqual(driveToTheEnd(a), driveToTheEnd(b));
  assert.deepEqual(a.getReceiptData(), b.getReceiptData());
});

test('each count sends home the two lowest baskets and refills half of the empty shelf spots', () => {
  let mostCounts = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const sim = openRace(seed);
    const pressKeys = createScriptedInputProvider('finish');
    let counted = 0;
    while (sim.state.phase === 'racing' || sim.state.phase === 'grid') {
      const cartsBefore = sim.state.racers.length;
      const count = sim.step(pressKeys(sim), SIM.fixedDt).find((event) => event.type === 'baskets-counted');
      if (!count) continue;
      counted += 1;
      const lowestLeft = Math.min(...sim.state.racers.map((racer) => getBasketValue(racer.basket)));
      assert.equal(sim.state.racers.length, cartsBefore - 2);
      assert.ok(count.out.every((cart) => cart.goodsValue <= lowestLeft));
      const stillEmpty = sim.state.stock.items.filter((item) => item.taken).length;
      assert.equal(count.restocked, Math.ceil((stillEmpty + count.restocked) / 2));
      assert.ok(sim.checkConservation().balanced);
    }
    mostCounts = Math.max(mostCounts, counted);
  }
  assert.equal(mostCounts, 3, 'nobody in eight races saw all three counts');
});

test('of equal baskets the one further back is in danger, and the last pair never is', () => {
  const cart = (id, sodas, totalProgress) => ({ id, totalProgress, basket: { items: Array(sodas).fill({ goodId: 'soda' }) } });
  const field = [cart('leader', 1, 90), cart('rich', 3, 10), cart('tail', 1, 20), cart('middle', 1, 50)];
  assert.deepEqual(lowestBaskets(field).map(({ id }) => id), ['tail', 'middle', 'leader', 'rich']);
  assert.deepEqual(cartsInDanger(field).map(({ id }) => id), ['tail', 'middle']);
  assert.deepEqual(cartsInDanger(field.slice(0, 2)), []);
});

test('nobody waits longer than the count allows for a parked player, who gets last place without a hang', () => {
  const sim = openRace(9);
  let startedAt = null;
  let countedAt = null;
  while (sim.state.phase === 'racing' || sim.state.phase === 'grid') {
    for (const event of sim.step(PARKED, SIM.fixedDt)) {
      if (event.type === 'basket-count-started') startedAt = sim.state.raceElapsedSec;
      if (event.type === 'baskets-counted') countedAt = sim.state.raceElapsedSec;
    }
  }
  assert.ok(Math.abs(countedAt - startedAt - LAST_BASKET.countWaitSec) < 0.05);
  let settlingSteps = 0;
  while (sim.state.phase === 'settling') {
    sim.step(PARKED, SIM.fixedDt);
    settlingSteps += 1;
  }
  assert.equal(sim.state.phase, 'finished');
  assert.ok(settlingSteps < 150, `${settlingSteps} steps until the receipt`);
  assert.equal(sim.state.racers.includes(sim.state.player), false);
  assert.equal(sim.getReceiptData().rank, 8);
  assert.equal(sim.getReceiptData().outAfterLap, 1);
});

test('a player with a light basket is warned on the way round and told on the receipt what was missing', () => {
  const sim = openRace(9);
  const drive = createScriptedInputProvider('beginner');
  const seen = [];
  while (sim.state.phase !== 'finished') {
    // Drops everything it picks up, so the basket stays too light
    for (const event of sim.step({ ...drive(sim), useItem: sim.state.tick % 2 === 0 }, SIM.fixedDt)) {
      if (event.type === 'basket-in-danger') seen.push(event);
      if (event.type === 'baskets-counted' && event.out.some((cart) => cart.isPlayer)) seen.push(event);
    }
  }
  assert.equal(seen[0].type, 'basket-in-danger');
  assert.ok(seen[0].needs > 0);
  assert.equal(seen.at(-1).type, 'baskets-counted');
  assert.equal(seen.filter(({ type, round }) => type === 'basket-in-danger' && round === seen.at(-1).round).length, 1);
  const { neededToStay, goodsValue } = sim.getReceiptData();
  assert.ok(neededToStay > goodsValue, `${neededToStay} needed, had ${goodsValue}`);
});

test('rolling back over the line at the start does not use up the warning', () => {
  const sim = openRace(9);
  const { totalLength } = sim.state.circuit.spline;
  const drive = createScriptedInputProvider('beginner');
  const warnings = [];
  while (sim.state.phase !== 'finished') {
    const isReversing = sim.state.raceElapsedSec < 6;
    const input = isReversing ? { ...PARKED, brake: 1 } : { ...drive(sim), useItem: sim.state.tick % 2 === 0 };
    for (const event of sim.step(input, SIM.fixedDt)) {
      if (event.type === 'basket-in-danger') warnings.push({ round: event.round, raced: sim.state.player.totalProgress });
    }
  }
  assert.ok(warnings.length > 0);
  for (const { round, raced } of warnings) assert.ok(raced >= totalLength * (round - 1 + LAST_BASKET.warnAfter), `round ${round} after ${raced} m`);
});

test('a cart further along stays with an equal basket, one further back needs a dollar more', () => {
  const sim = openRace(9);
  while (sim.state.phase === 'grid') sim.step(PARKED, SIM.fixedDt);
  const { racers, player } = sim.state;
  const soda = { goodId: 'soda' };
  for (const racer of racers) racer.basket.items = racer === player ? [] : [soda];
  const needsAt = (progress) => {
    player.totalProgress = progress;
    return sim.getHudSnapshot().gapText;
  };
  const price = getBasketValue({ items: [soda] });
  assert.equal(needsAt(1000), `NEED $${price} MORE`);
  assert.equal(needsAt(-1000), `NEED $${price + 1} MORE`);
});

test('carts sent home stay parked and are never hit again', () => {
  const sim = openRace(3);
  const pressKeys = createScriptedInputProvider('finish');
  const stateOf = (racer) => ({ x: racer.x, z: racer.z, goods: racer.basket.items.length, spins: racer.timesSpun });
  const parked = new Map();
  while (sim.state.phase !== 'finished') {
    for (const event of sim.step(pressKeys(sim), SIM.fixedDt)) {
      assert.equal(parked.has(event.racerId), false, `${event.type} for a cart that is out`);
    }
    for (const racer of sim.state.lastBasket.knockedOut) if (!parked.has(racer.id)) parked.set(racer.id, stateOf(racer));
  }
  assert.equal(parked.size, 6);
  for (const racer of sim.state.lastBasket.knockedOut) assert.deepEqual(stateOf(racer), parked.get(racer.id));
});

test('refilled spots hold new goods of the same kind and the accounting expects them', () => {
  const stock = createShelfStock(createCircuit('fresh-hall'), 5);
  const kinds = stock.items.map((item) => item.goodId);
  const cart = { basket: { items: stock.items.map((item) => ({ uid: item.uid })) } };
  for (const item of stock.items) item.taken = true;
  assert.equal(restockShelves(stock, 0.5, createSeededRandom(1)), Math.ceil(stock.items.length / 2));
  assert.deepEqual(stock.items.map((item) => item.goodId), kinds);
  assert.equal(verifyGoodsConservation(stock, [cart], [], 0).balanced, true);
  assert.equal(verifyGoodsConservation(stock, [], [], 0).balanced, false);
});

test('a normal race knows nothing about counts', () => {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 571 });
  assert.equal(driveToTheEnd(sim).length, 0);
  assert.equal('lastBasket' in sim.state, false);

  assert.equal(sim.state.totalLaps, 3);
  assert.equal(sim.state.racers.length, 8);
});

test('a shopper sent home with goods earns no stamps', () => {
  const raceWith = (seed) => {
    const sim = openRace(seed);
    const pressKeys = createScriptedInputProvider('finish');
    while (sim.state.phase !== 'finished') sim.step(pressKeys(sim), SIM.fixedDt);
    return sim.getReceiptData();
  };
  const isRichLoser = ({ outAfterLap, totalDue }) => outAfterLap && totalDue >= 100;
  let receipt = null;
  for (let seed = 500; seed < 530 && !(receipt && isRichLoser(receipt)); seed++) receipt = raceWith(seed);
  assert.ok(isRichLoser(receipt), 'one of these seeds goes home with a basket worth a stamp');
  assert.equal(receipt.stampsEarned, 0);
});

test('the store music keeps playing real notes on every lap there is', () => {
  const param = { setTargetAtTime() {} };
  globalThis.GainNode = class {
    gain = param;
    connect() {}
  };
  const ctx = { currentTime: 0 };
  let notes = 0;
  const check = (out, sound) => {
    notes += 1;
    for (const [name, value] of Object.entries(sound)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${name} on lap ${lap}`);
  };
  let lap = 1;
  const music = createStoreMusic(ctx, { tone: check, noise: check }, {});
  for (; lap <= LAST_BASKET.laps; lap++) {
    const before = notes;
    for (let i = 0; i < 60; i++) {
      ctx.currentTime += 0.05;
      music.follow(lap);
    }
    assert.ok(notes > before + 20, `lap ${lap} is silent`);
  }
  delete globalThis.GainNode;
});
