// FIRST DAY: the orders come one by one, only when the last one has been done, and the round waits for the shopper.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createCircuit } from '../game/src/circuits/index.js';
import { FIRST_DAY, createFirstDay } from '../game/src/first-day.js';
import { createFirstTips, nothingLearned } from '../game/src/first-tips.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { cleanProgress, isNewcomer } from '../game/src/shopper-progress.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { ORDERS, STAMP_SEC, createOrderBook } from '../game/src/training-orders.js';
import { SIM } from '../game/src/tuning.js';

const DT = 1 / 60;
const NOTHING = { steer: 0 };
const newcomer = () => ({ speed: 0, finished: false, basket: { items: [] }, push: { mode: 'stand-hold', marks: [null, null, null, null] } });

function follow(book, player, seconds, input = NOTHING, events = []) {
  for (let t = 0; t < seconds; t += DT) book.watch({ input, events: t === 0 ? events : [], player, dt: DT });
}

test('an order waits for the hands however long that takes, and gives a plainer hint after twelve seconds', () => {
  const book = createOrderBook();
  const player = newcomer();
  follow(book, player, 11);
  assert.deepEqual([book.order().id, book.read().isStuck], ['steer', false]);
  follow(book, player, 40);
  assert.deepEqual([book.order().id, book.read().isStuck], ['steer', true]);
  follow(book, player, 0.1, { steer: -1 });
  assert.equal(book.read().stamp, null, 'one side is not enough');
  follow(book, player, 0.1, { steer: 1 });
  assert.equal(book.read().stamp, 'done');
  follow(book, player, STAMP_SEC + 0.1);
  assert.deepEqual([book.order().id, book.read().isStuck], ['push', false]);
});

test('every order has a key to press or something to look at, a sentence and a plainer one', () => {
  const names = { left: 'A', right: 'D', drive: 'W', drift: 'SPACE', boost: 'F', throw: 'E', swap: 'Q' };
  assert.deepEqual(ORDERS.map(({ id }) => id), ['steer', 'push', 'grab', 'heavy', 'drift', 'boost', 'swap', 'throw', 'checkout']);
  for (const order of ORDERS) {
    for (const words of [order.say(names), order.plain(names)]) assert.doesNotMatch(words, /undefined/);
    assert.notEqual(order.say(names), order.plain(names));
  }
});

test('missing the beat is not held against anybody', () => {
  const book = createOrderBook(ORDERS.slice(1));
  const player = newcomer();
  player.push.mode = 'seated';
  follow(book, player, 0.1);
  assert.equal(book.read().stamp, 'missed');
  follow(book, player, STAMP_SEC + 0.1);
  assert.equal(book.order().id, 'grab');
});

const openTraining = () => {
  const rules = createFirstDay();
  const sim = createRaceSimulation(createCircuit(FIRST_DAY.circuitId), { seed: FIRST_DAY.seed, managerBoss: true, houseRules: rules });
  const tick = (input) => rules.watch(input, sim.step(input, SIM.fixedDt), sim.state, SIM.fixedDt);
  return { sim, tick, orderNow: () => sim.getHudSnapshot().firstDay.order.id };
};

test('the doors stay shut until the wheel has been tried', () => {
  const { sim, tick } = openTraining();
  assert.deepEqual(sim.state.racers.map(({ isPlayer }) => isPlayer), [false, true]);
  for (let i = 0; i < 1200; i++) tick(NOTHING);
  assert.equal(sim.state.phase, 'grid');
  for (let i = 0; i < 600; i++) tick({ steer: i < 30 ? -1 : i < 60 ? 1 : 0 });
  assert.equal(sim.state.phase, 'racing');
});

test('whoever does as the manager says is through in a minute with every order done', () => {
  const { sim, tick, orderNow } = openTraining();
  const drive = createScriptedInputProvider('finish');
  const press = { boost: 'boostTap', swap: 'swapTap', throw: 'useItem' };
  let ticks = 0;
  for (; sim.state.phase !== 'finished' && ticks < 60 * 180; ticks++) {
    const keys = drive(sim);
    if (orderNow() === 'steer') keys.steer = ticks % 60 < 30 ? -1 : 1;
    if (press[orderNow()]) keys[press[orderNow()]] = ticks % 60 === 0;
    tick(keys);
  }
  const { diploma } = sim.getReceiptData({});
  assert.equal(diploma.length, ORDERS.length);
  assert.ok(diploma.every((mark) => mark === 'done'), diploma.join());
  assert.ok(ticks / 60 > 35 && ticks / 60 < 90, `${(ticks / 60).toFixed(0)} s`);
});

test('somebody who will not drift keeps driving laps instead of being sent home', () => {
  const { sim, tick } = openTraining();
  const drive = createScriptedInputProvider('novice');
  for (let i = 0; i < 60 * 100; i++) tick({ ...drive(sim), ...(i < 60 && { steer: i < 30 ? -1 : 1 }), drift: false });
  assert.equal(sim.getHudSnapshot().firstDay.order.id, 'drift');
  assert.equal(sim.state.player.finished, false);
  assert.ok(sim.state.player.lap >= 3 && sim.state.totalLaps > sim.state.player.lap);
});

test('the title offers the training until it is done, skipped or raced past', () => {
  assert.equal(isNewcomer(cleanProgress(null)), true);
  assert.equal(isNewcomer(cleanProgress({ firstDay: 'skipped' })), false);
  assert.equal(isNewcomer(cleanProgress({ racesCompleted: 1 })), false);
  assert.equal(cleanProgress({ firstDay: '<b>' }).firstDay, '');
});

test('tips come one at a time and never about something already done', () => {
  const learned = { ...nothingLearned(), pickup: true };
  const tips = createFirstTips(learned);
  const state = { player: { x: 0, z: 0, heading: 0, fizz: 0, liveRank: 1, basket: { items: [] } }, racers: [], circuit: {} };
  assert.match(tips.read(state, 0.1, null), /DRIFT/);
  learned.drift = true;
  assert.equal(tips.read(state, 0.1, null), '');
  for (let i = 0; i < 200; i++) assert.doesNotMatch(tips.read(state, 0.1, null), /DRIFT|GOODS TO STACK/);
});

test('a tip names the key it is about', () => {
  const learned = { ...nothingLearned(), pickup: true };
  const state = { player: { x: 0, z: 0, heading: 0, fizz: 2, liveRank: 1, basket: { items: [{ goodId: 'tp' }] } }, racers: [], circuit: { boostPads: [{}] } };
  const read = () => createFirstTips(learned).read(state, 0.1, (control) => `<${control}>`);
  assert.match(read(), /HOLD <drift>/);
  learned.drift = true;
  assert.match(read(), /TAP <boost>/);
  learned.boost = true;
  assert.match(read(), /TAP <throw>/);
});
