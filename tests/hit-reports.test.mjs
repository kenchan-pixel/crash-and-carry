import test from 'node:test';
import assert from 'node:assert/strict';

import { createItemWorld } from '../game/src/goods-as-items.js';
import { reportHit } from '../game/src/hit-reports.js';
import { winningMargin } from '../game/src/receipt-lines.js';
import { stepItemWorld } from '../game/src/thrown-hazards.js';
import { GOODS_CATALOG } from '../game/src/tuning.js';

const player = { id: 'kit', name: 'KIT', isPlayer: true };
const state = { player, racers: [player, { id: 'twins', name: 'THE TWINS' }, { id: 'gus', name: 'GUS' }] };
const hit = (fields) => reportHit({ type: 'spin-hit', isPlayer: false, droppedCount: 0, ...fields }, state);

test('a hit the shopper lands names the victim and the goods to grab', () => {
  assert.deepEqual([hit({ attackerId: 'kit', racerId: 'twins', droppedCount: 3, sourceKind: 'watermelon' })].map(({ title, sub }) => [title, sub]), [['TWINS SPUN OUT!', '3 GOODS ON THE FLOOR: GRAB THEM']]);
  assert.equal(hit({ attackerId: 'kit', racerId: 'gus', droppedCount: 1, sourceKind: 'turkey' }).sub, '1 GOOD ON THE FLOOR: GRAB THEM');
  assert.equal(hit({ type: 'oil-slip', attackerId: 'kit', racerId: 'gus', droppedCount: undefined }).sub, 'YOUR OIL GOT THEM');
  assert.equal(hit({ type: 'shield-block', attackerId: 'kit', racerId: 'gus' }).title, 'GUS BLOCKED IT!');
});

test('a hit the shopper takes says who did it and with what', () => {
  assert.equal(hit({ isPlayer: true, attackerId: 'gus', racerId: 'kit', droppedCount: 2, sourceKind: 'watermelon' }).sub, "GUS'S MELON: YOU DROPPED 2 GOODS");
  assert.equal(hit({ isPlayer: true, attackerId: null, racerId: 'kit', droppedCount: 1, sourceKind: 'forklift' }).sub, 'A FORKLIFT: YOU DROPPED 1 GOOD');
  assert.equal(hit({ type: 'tp-snag', isPlayer: true, attackerId: 'twins', racerId: 'kit' }).sub, "TWINS'S TOILET ROLL");
});

test('hits between rivals, and other events, say nothing', () => {
  assert.equal(hit({ attackerId: 'gus', racerId: 'twins' }), null);
  assert.equal(hit({ type: 'pickup', isPlayer: true }), null);
  assert.equal(hit({ type: 'ram', attackerId: 'kit', racerId: 'gus' }), null);
});

test('every good says in one line what throwing it does', () => {
  for (const { id, does } of Object.values(GOODS_CATALOG)) assert.ok(does.length > 10 && does.length <= 42, `${id}: ${does}`);
});

test('a shield that stops oil, flour or toilet roll names the shopper who threw it', () => {
  const circuit = { spline: null };
  const cart = (id, z) => ({ id, name: id, x: 0, z, heading: 0, invulnTimer: 0, hitIds: new Set(), shieldActive: id === 'gus' });
  for (const kind of ['oil', 'flour', 'tp']) {
    const world = createItemWorld();
    const racers = [cart('kit', 0), cart('gus', -4.2)];
    if (kind === 'tp') world.trails.push({ ownerId: 'kit', ttl: 1, hitIds: new Set() });
    else world.slicks.push({ kind, ownerId: 'kit', x: 0, z: -4.2, radius: 1, ttl: 1, graceTimer: 1, hitIds: new Set() });
    const block = stepItemWorld(world, racers, circuit, 1 / 60, () => null).find(({ type }) => type === 'shield-block');
    assert.equal(block.attackerId, 'kit', kind);
  }
});

test('the winning margin is a gap between two carts that both reached the till', () => {
  const row = (finishOrder, finishTime, timedOut = false) => ({ finishOrder, finishTime, timedOut });
  assert.equal(winningMargin({ finishOrder: 1, standings: [row(2, 90.5), row(1, 90.42)] }), '0.08S');
  assert.equal(winningMargin({ finishOrder: 1, standings: [row(1, 90), row(2, 120, true)] }), null);
  assert.equal(winningMargin({ finishOrder: 2, standings: [row(1, 90), row(2, 91)] }), null);
});
