import test from 'node:test';
import assert from 'node:assert/strict';
import { standAtTill } from '../game/src/till-rank.js';

const row = (name, goodsValue, multiplier, isPlayer = false) => ({ racer: { name, isPlayer }, goodsValue, multiplier, total: goodsValue * multiplier });

test('a full cart far back on the road can be first at the till', () => {
  const { rank, isWinning, big, hint } = standAtTill([row('DASH', 50, 5), row('OLGA', 60, 3), row('KIT', 200, 2, true)]);
  assert.deepEqual([rank, isWinning, big, hint], [1, true, 'RICHEST', 'BY $150, DASH NEXT']);
});

test('the hint names goods that really win, or the lead when goods are too far away', () => {
  const near = standAtTill([row('DASH', 50, 5), row('KIT', 100, 2, true)]);
  assert.deepEqual([near.rank, near.big, near.label], [2, '+$26', 'GRAB THIS MUCH']);
  assert.ok((100 + 26) * 2 > 250);
  assert.equal(standAtTill([row('DASH', 100, 5), row('KIT', 120, 2, true)]).label, 'CROSS THE LINE FIRST');
  assert.equal(standAtTill([row('DASH', 200, 5), row('KIT', 120, 2, true)]).big, '+$381');
  assert.equal(standAtTill([row('DASH', 20, 5), row('KIT', 0, 3, true)]).label, 'CART EMPTY');
});
