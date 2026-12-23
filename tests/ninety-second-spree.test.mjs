import test from 'node:test';
import assert from 'node:assert/strict';

import { createCircuit, CIRCUIT_LIST } from '../game/src/circuits/index.js';
import { getBasketValue, pushBasketItem } from '../game/src/cart-load.js';
import { SPREE, createSpree, moneyNow, richestFirst } from '../game/src/ninety-second-spree.js';
import { fileRaceResult } from '../game/src/race-results.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { goodsLines, multiplierLine, standingsTable, subtotalLine, winningMargin } from '../game/src/receipt-lines.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { pickRichest } from '../game/src/spree-cards.js';
import { SIM } from '../game/src/tuning.js';

const openSpree = (seed, circuitId = 'fresh-hall', reverse = false) =>
  createRaceSimulation(createCircuit(circuitId, { reverse }), { seed, houseRules: createSpree() });

function playUntil(sim, isEnough, pressKeys = createScriptedInputProvider('finish')) {
  const events = [];
  for (let tick = 0; tick < 60 * 120 && sim.state.phase !== 'finished' && !isEnough(sim.state); tick++) {
    events.push(...sim.step(pressKeys(sim), SIM.fixedDt));
  }
  return events;
}

test('on every track, both ways, the doors close after 90 seconds with everybody ranked by money and no good lost', () => {
  CIRCUIT_LIST.forEach(({ id }, i) => {
    const sim = openSpree(900 + i, id, i % 2 === 1);
    playUntil(sim, () => false);
    const { state } = sim;
    assert.equal(state.phase, 'finished', id);
    assert.ok(Math.abs(state.raceElapsedSec - SPREE.seconds) < 0.05, `${id} closed at ${state.raceElapsedSec}`);
    assert.ok(state.racers.every((racer) => racer.tillTrips >= 2), `${id}: somebody never came round twice`);
    assert.ok(sim.checkConservation().balanced, id);
    const { standings, rank, totalDue } = sim.getReceiptData();
    assert.deepEqual(standings.map((row) => row.rank), [1, 2, 3, 4, 5, 6, 7, 8], id);
    for (let place = 1; place < 8; place++) assert.ok(standings[place - 1].totalDue >= standings[place].totalDue, id);
    assert.equal(standings[rank - 1].isPlayer, true, id);
    assert.equal(sim.getHudSnapshot().rank, rank, id);
    assert.equal(totalDue, moneyNow(state.player), id);
  });
});

test('the till takes the whole basket, pays full price for it and sends the cart on empty', () => {
  const sim = openSpree(7);
  const { player } = sim.state;
  let valueBefore = 0;
  const pressKeys = createScriptedInputProvider('finish');
  const events = playUntil(sim, ({ racers }) => {
    if (player.tillTrips === 0) valueBefore = getBasketValue(player.basket);
    return racers[0] && player.tillTrips === 1;
  }, pressKeys);
  const sale = events.find((event) => event.type === 'rung-up' && event.isPlayer);
  assert.ok(valueBefore > 0);
  assert.ok(Math.abs(sale.value - valueBefore) <= 90, 'the basket as it was on the line');
  assert.equal(player.rungUp, sale.value);
  assert.equal(player.basket.items.length, 0);
  assert.equal(player.soldGoods.length, sale.count);
  assert.ok(sim.checkConservation().balanced);
});

test('what never reaches the till counts half, and a last call says so in time', () => {
  const sim = openSpree(11);
  const events = playUntil(sim, () => false);
  const calls = events.filter((event) => event.type === 'last-call');
  assert.equal(calls.length, 1);
  for (const racer of sim.state.racers) {
    const inCart = getBasketValue(racer.basket);
    assert.equal(racer.finalTotalDue, racer.rungUp + Math.round(inCart * SPREE.shareForLate));
    assert.equal(racer.finalGoodsValue, racer.rungUp + inCart);
  }
});

test('the same presses give the same money', () => {
  const run = () => {
    const sim = openSpree(23, 'frozen-vault');
    playUntil(sim, () => false, createScriptedInputProvider('cover'));
    return sim.state.racers.map(({ id, rungUp, finalTotalDue }) => [id, rungUp, finalTotalDue]);
  };
  assert.deepEqual(run(), run());
});

test('the card shows the richest four and always the player', () => {
  const sim = openSpree(3);
  const { racers, player } = sim.state;
  for (const racer of racers) racer.rungUp = racer.isPlayer ? 0 : 100;
  const rows = pickRichest(richestFirst(racers));
  assert.equal(rows.length, 5);
  assert.equal(rows[4].racer, player);
  assert.equal(rows[4].place, 8);
  player.rungUp = 500;
  assert.equal(pickRichest(richestFirst(racers))[0].racer, player);
});

test('the receipt prints what was sold, the trips and the half-price rest, and a spree keeps its own record', () => {
  const sim = openSpree(7);
  playUntil(sim, () => false);
  const { player } = sim.state;
  pushBasketItem(player.basket, { uid: 'late-tv', goodId: 'tv' });
  const receipt = sim.getReceiptData();
  assert.equal(receipt.items.length, player.soldGoods.length + player.basket.items.length);
  assert.match(goodsLines(receipt.items, 5)[0].html, /\$/);
  assert.match(subtotalLine(receipt), new RegExp(`RUNG UP IN ${player.tillTrips} TRIPS`));
  assert.match(multiplierLine(receipt), /STILL IN THE CART: HALF/);
  assert.match(standingsTable(receipt.standings, 5), /TRIPS<\/td>/);
  const first = { ...receipt, finishOrder: 1 };
  assert.equal(winningMargin(first), `$${receipt.standings[0].totalDue - receipt.standings[1].totalDue}`);

  let saved = null;
  const menus = { loadProgress: () => ({ bestTotalDue: 80, bestSpree: 10 }), saveProgress: (patch) => { saved = patch; } };
  fileRaceResult({ getReceiptData: () => receipt }, menus, false);
  assert.equal(saved.bestTotalDue, 80);
  assert.equal(saved.bestSpree, receipt.totalDue);
});
