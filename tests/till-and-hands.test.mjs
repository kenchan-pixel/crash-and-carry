// What the screen says a shopper would pay right now, and what the hands feel: live totals, steering, saved keys.

import test from 'node:test';
import assert from 'node:assert/strict';

import { bindKey, cleanBindings, controlOfKey, usualBindings } from '../game/src/key-bindings.js';
import { createLiveTotals, readLiveTotals, settleNow } from '../game/src/live-totals.js';
import { cleanSettings } from '../game/src/player-settings.js';
import { cleanSteering, steeringFeel, turnWheel } from '../game/src/steering-feel.js';

const RACING = { raceSec: 10, firstFinishTime: null, finishLineAt: 900 };
const shopper = (id, liveRank, totalProgress, price) => ({
  id, liveRank, totalProgress, finished: false, basket: { items: [{ uid: id, goodId: 'tv', price }] },
});

test('the leader is worth ×5, everyone else ×3 less half a point a second, never under ×1', () => {
  assert.deepEqual(settleNow(100, 0, true), { goodsValue: 100, multiplier: 5, total: 500 });
  assert.equal(settleNow(100, 0, false).multiplier, 3);
  assert.equal(settleNow(100, 1, false).multiplier, 2.5);
  assert.equal(settleNow(100, 60, false).multiplier, 1);
});

test('live totals settle the race with the gaps of this moment', () => {
  const [first, second, last] = readLiveTotals([shopper('a', 1, 300), shopper('b', 2, 276), shopper('c', 3, 0)], RACING);
  assert.deepEqual([first.multiplier, second.multiplier, last.multiplier], [5, 2.5, 1]); // 24 m is one second
  for (const { goodsValue, multiplier, total } of [first, second, last]) assert.equal(total, Math.round(goodsValue * multiplier));
});

test('once somebody has checked out the clock runs, and a paid bill does not move', () => {
  const paid = { ...shopper('a', 1, 900), finished: true, finalGoodsValue: 80, finishMultiplier: 5, finalTotalDue: 400 };
  const race = { raceSec: 102, firstFinishTime: 100, finishLineAt: 900 };
  const [winner, late] = readLiveTotals([paid, shopper('b', 2, 900)], race);
  assert.equal(winner.total, 400);
  assert.equal(late.multiplier, 2); // two seconds late already
});

test('two carts side by side do not make the ×5 flicker', () => {
  const totals = createLiveTotals();
  const leaders = new Set();
  const racers = [shopper('a', 1, 100), shopper('b', 2, 100)];
  for (let tick = 0; tick < 60; tick++) {
    const isAhead = tick % 2 === 0;
    Object.assign(racers[0], { liveRank: isAhead ? 1 : 2, totalProgress: isAhead ? 100.3 : 99.7 });
    racers[1].liveRank = isAhead ? 2 : 1;
    leaders.add(totals.read(racers, { ...RACING, raceSec: tick / 60 }).find(({ multiplier }) => multiplier === 5).racer.id);
  }
  assert.equal(leaders.size, 1);
});

test('the steering setting slows the wheel and shortens the lock, or the other way round', () => {
  assert.deepEqual([0.5, 1, 1.5].map((steering) => +steeringFeel(steering).lock.toFixed(2)), [0.65, 1, 1.25]);
  const afterTenth = (steering) => {
    let wheel = 0;
    for (let tick = 0; tick < 6; tick++) wheel = turnWheel(wheel, 1, steering, 1 / 60);
    return wheel;
  };
  assert.ok(afterTenth(0.5) < afterTenth(1) && afterTenth(1) < afterTenth(1.5));
  assert.equal(turnWheel(0.02, 0, 1, 1 / 60), 0);
  assert.deepEqual([undefined, 'x', 0, 9, 0.74].map(cleanSteering), [1, 1, 0.5, 1.5, 0.7]);
  assert.equal(cleanSettings({}).steering, 1);
});

// The keys as they were saved before BOOST and SWAP existed
const oldSave = () => ({
  drive: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  drift: ['Space', 'ShiftLeft', 'ShiftRight'], throw: ['KeyE', 'KeyF'], horn: ['KeyH'], pause: ['Escape', 'KeyP'], restart: ['KeyR'],
});

test('an old save gets the new controls on their usual keys', () => {
  assert.deepEqual(cleanBindings(oldSave()), usualBindings());
});

test('keys a shopper chose survive the new controls', () => {
  const mine = { ...oldSave(), throw: ['KeyF'], horn: ['KeyQ'] };
  const keys = cleanBindings(mine);
  assert.deepEqual([keys.throw, keys.horn], [['KeyF'], ['KeyQ']]);
  assert.equal(controlOfKey(keys, 'KeyF'), 'throw');
  assert.ok(keys.boost.length > 0 && keys.swap.length > 0);
  const all = Object.values(keys).flat();
  assert.equal(new Set(all).size, all.length, 'no key does two things');
  assert.deepEqual(cleanBindings(keys), keys);
});

test('boost and swap can be moved like any other control', () => {
  const { bindings } = bindKey(usualBindings(), 'boost', 'KeyJ');
  assert.equal(bindings.boost[0], 'KeyJ');
  assert.deepEqual(cleanBindings(bindings), bindings);
  assert.deepEqual(cleanBindings({ ...oldSave(), throw: ['<b>'] }), usualBindings());
});
