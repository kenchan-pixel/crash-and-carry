import test from 'node:test';
import assert from 'node:assert/strict';

import { listPrizes, prizesInUse, togglePrize } from '../game/src/album-prizes.js';
import { createBasket, getBasketLoad, pushBasketItem } from '../game/src/cart-load.js';
import { createCircuit } from '../game/src/circuits/index.js';
import { ALBUM_GOOD_IDS, ALBUM_VARIANTS, recordAlbumEvent } from '../game/src/goods-album.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { cleanProgress } from '../game/src/shopper-progress.js';
import { SIM } from '../game/src/tuning.js';

const HANDS_OFF = { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false };

function progressWithCards(count) {
  const progress = cleanProgress(null);
  const cards = ALBUM_GOOD_IDS.flatMap((id) => ALBUM_VARIANTS.map((variant) => [id, variant])).slice(0, count);
  for (const [id, variant] of cards) progress.album = recordAlbumEvent(progress.album, id, variant).album;
  return progress;
}

function parkPlayerWith(circuitId, goods) {
  const sim = createRaceSimulation(createCircuit(circuitId), { seed: 5 });
  const { player } = sim.state;
  sim.state.phase = 'racing';
  player.push.mode = 'seated';
  for (const goodId of goods) pushBasketItem(player.basket, { uid: `own-${goodId}`, goodId, golden: false });
  return sim;
}

test('album prizes are won at 8, 16 and 24 cards and can be put away', () => {
  assert.deepEqual([7, 8, 16, 23, 24].map((count) => listPrizes(progressWithCards(count)).filter(({ isWon }) => isWon).length), [0, 1, 2, 2, 3]);
  const progress = progressWithCards(9);
  assert.deepEqual(prizesInUse(progress), { chromePaint: true, airHorn: false, goldReceipt: false });
  progress.prizesPutAway = togglePrize(progress, 'chromePaint');
  assert.equal(prizesInUse(cleanProgress(progress)).chromePaint, false);
  progress.prizesPutAway = togglePrize(progress, 'chromePaint');
  assert.equal(prizesInUse(progress).chromePaint, true);
});

test('vacuums are sold in departments 2 to 4 only', () => {
  const sold = (id, reverse) => createCircuit(id, { reverse }).goodsPlacements.filter(({ goodId }) => goodId === 'vacuum').length;
  assert.equal(sold('fresh-hall', false) + sold('fresh-hall', true), 0);
  for (const id of ['frozen-vault', 'loading-bay', 'closing-bell']) assert.equal(sold(id, false), 2, id);
});

test('a running vacuum pulls in goods from half an aisle away, then stops', () => {
  const sim = parkPlayerWith('loading-bay', ['tp', 'vacuum']);
  const { player, droppedGoods } = sim.state;
  const dropBeside = (uid) => droppedGoods.push({
    uid, goodId: 'oil', golden: false, x: player.x + Math.cos(player.heading) * 4, z: player.z - Math.sin(player.heading) * 4,
    vx: 0, vz: 0, pickupDelay: 0, rollingHazardTimer: 0, ownerId: null, source: 'drop',
  });
  for (const rival of sim.state.racers) if (!rival.isPlayer) rival.finished = true;
  dropBeside('far-oil');
  sim.step(HANDS_OFF, SIM.fixedDt);
  assert.equal(getBasketLoad(player.basket), 6, 'out of reach without the vacuum');
  const events = sim.step({ ...HANDS_OFF, useItem: true }, SIM.fixedDt);
  assert.ok(events.some(({ type, uid, isPlayer }) => type === 'pickup-dropped' && uid === 'far-oil' && isPlayer));
  assert.equal(getBasketLoad(player.basket), 3, 'vacuum spent, oil taken');
  for (let i = 0; i < 200; i++) sim.step(HANDS_OFF, SIM.fixedDt);
  dropBeside('late-oil');
  sim.step(HANDS_OFF, SIM.fixedDt);
  assert.ok(droppedGoods.some(({ uid }) => uid === 'late-oil'));
});

test('a rival switches its vacuum on only beside two loose goods it has room for', () => {
  const sim = parkPlayerWith('closing-bell', []);
  const { state } = sim;
  const rival = state.racers[0];
  rival.push.mode = 'seated';
  rival.aiThrowCooldown = 0;
  rival.basket = createBasket();
  for (const goodId of ['tp', 'vacuum']) pushBasketItem(rival.basket, { uid: `r-${goodId}`, goodId, golden: false });
  for (const good of state.stock.items) good.taken = true;
  sim.step(HANDS_OFF, SIM.fixedDt);
  assert.equal(rival.vacuumTimer, 0);
  const ahead = (metres) => ({ x: rival.x + Math.sin(rival.heading) * metres, z: rival.z + Math.cos(rival.heading) * metres });
  state.stock.items.slice(0, 2).forEach((good, i) => Object.assign(good, { goodId: 'soda', taken: false }, ahead(6 + i)));
  sim.step(HANDS_OFF, SIM.fixedDt);
  assert.ok(rival.vacuumTimer > 0);
});
