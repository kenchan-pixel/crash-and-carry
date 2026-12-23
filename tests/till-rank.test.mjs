import test from 'node:test';
import assert from 'node:assert/strict';
import { mostGoodsFor, standAtTill } from '../game/src/till-rank.js';
import { computeTotalDue } from '../game/src/time-multiplier.js';

// place: on the road; room: free load in the cart
const row = (name, goodsValue, multiplier, { place = 2, room = 20, finished = false, isPlayer = false } = {}) => ({
  racer: { name, isPlayer, liveRank: place, finished, basket: { capacity: room, items: [] } },
  goodsValue,
  multiplier,
  total: computeTotalDue(goodsValue, multiplier),
});
const kit = (goodsValue, multiplier, more) => row('KIT', goodsValue, multiplier, { place: 3, ...more, isPlayer: true });

test('a full cart far back on the road can be first at the till', () => {
  const { rank, isWinning, big, hint } = standAtTill([row('DASH', 50, 5, { place: 1 }), row('OLGA', 60, 3), kit(200, 2)]);
  assert.deepEqual([rank, isWinning, big, hint], [1, true, 'RICHEST', 'BY $150, DASH NEXT']);
});

test('level totals go to whoever is ahead on the road, so only one of the two is told they win', () => {
  const behind = standAtTill([row('OLGA', 45, 5, { place: 1, finished: true }), kit(90, 2.5)]);
  assert.deepEqual([behind.rank, behind.isWinning, behind.big], [2, false, '+$1']);
  const ahead = standAtTill([row('OLGA', 90, 2.5), kit(45, 5, { place: 1 })]);
  assert.deepEqual([ahead.isWinning, ahead.hint], [true, 'LEVEL WITH OLGA']);
});

test('the amount to grab always ends above the richest cart, whatever the till rounds', () => {
  assert.equal(standAtTill([row('DASH', 60, 5, { place: 1 }), kit(38, 2.75)]).big, '+$72'); // $71 more ends level at $300
  let checked = 0;
  for (let goods = 5; goods < 200; goods += 7) {
    for (const multiplier of [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3]) {
      const { big, label } = standAtTill([row('DASH', 77, 5, { place: 1 }), kit(goods, multiplier)]);
      if (label !== 'GRAB THIS MUCH') continue;
      const missing = Number(big.slice(2));
      assert.ok(computeTotalDue(goods + missing, multiplier) > 385, `$${goods} x${multiplier}: ${big} is not enough`);
      assert.ok(missing === 1 || computeTotalDue(goods + missing - 1, multiplier) <= 385, `$${goods} x${multiplier}: ${big} is too much`);
      checked += 1;
    }
  }
  assert.ok(checked > 20);
});

test('the most a cart still holds is a real pile of goods', () => {
  assert.deepEqual([0, 4, 6, 12].map(mostGoodsFor), [0, 45, 90, 180]);
  assert.ok(mostGoodsFor(5) < 90, 'a TV does not fit in 5');
});

test('a win is only promised where the goods still fit, or where the x5 is free and enough', () => {
  const full = standAtTill([row('DASH', 189, 5, { place: 1 }), kit(178, 2.5, { room: 5 })]);
  assert.deepEqual([full.big, full.label, full.hint], ['×5', 'CROSS THE LINE FIRST', 'AND YOU WIN']);
  assert.ok(178 * 5 > 189 * 3); // whoever takes the x5 leaves the others at x3 or less

  const tooLate = standAtTill([row('DASH', 189, 5, { place: 1, finished: true }), kit(178, 2.5, { room: 5 })]);
  assert.deepEqual([tooLate.big, tooLate.label, tooLate.isWinning], ['$500', 'BEHIND DASH', false]);
  const tooPoor = standAtTill([row('DASH', 189, 5, { place: 1 }), kit(60, 2.5, { room: 2 })]);
  assert.deepEqual([tooPoor.label, tooPoor.hint], ['BEHIND DASH', 'HIT THEM: GOODS FALL OUT']);
  assert.equal(standAtTill([row('DASH', 20, 5, { place: 1 }), kit(0, 3)]).label, 'CART EMPTY');
});
