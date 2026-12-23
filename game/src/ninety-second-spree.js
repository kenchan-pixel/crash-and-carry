// 90 SECOND SPREE: no finish line, only a clock. Every time a cart rolls through the checkout its whole basket is
// rung up and the cart drives on empty and quick. When the doors close, what is still in the cart counts half.
// So: one heavy trip or three light ones, and never far from the till at the end.
//
// These are house rules for race-rules.js, like last-basket.js. Whoever of the eight has the most money wins.

import { getBasketValue } from './cart-load.js';
import { printedGoods } from './checkout-bill.js';

export const SPREE = Object.freeze({
  seconds: 90,
  shareForLate: 0.5, // of what never reached the till
  lastCallSec: 20,
  listGoal: 250, // dollars through the till for the shopping-list stamp
  rivalAppetite: 12, // rivals who shop light in a normal race come home with too little here
});

const NO_FINAL_LAP = 99;

export const moneyNow = (racer) => racer.rungUp + Math.round(getBasketValue(racer.basket) * SPREE.shareForLate);

export function richestFirst(racers) {
  return [...racers].sort((a, b) => moneyNow(b) - moneyNow(a) || b.rungUp - a.rungUp || b.totalProgress - a.totalProgress);
}

function asSpreeShopper(spec) {
  return {
    ...spec,
    targetLoad: Math.max(SPREE.rivalAppetite, spec.targetLoad),
    temperament: spec.temperament === 'late-sweeper' ? 'balanced' : spec.temperament,
  };
}

export function createSpree() {
  function openRace(state) {
    for (const racer of state.racers) {
      if (!racer.isPlayer) racer.spec = asSpreeShopper(racer.spec);
      Object.assign(racer, { rungUp: 0, tillTrips: 0, soldGoods: [] });
    }
    state.spree = { lastCallMade: false };
    state.shoppingList = {
      goalId: 'spree',
      label: `RING UP $${SPREE.listGoal}`,
      isDone: (racer) => racer.rungUp >= SPREE.listGoal,
      follow: () => null,
    };
  }

  function ringUp(state, racer) {
    const value = getBasketValue(racer.basket);
    const goods = racer.basket.items.splice(0);
    racer.tillTrips += 1;
    racer.rungUp += value;
    racer.soldGoods.push(...goods);
    state.itemWorld.usedCount += goods.length; // sold goods leave the store
    state.eventsQueue.push({
      type: 'rung-up', racerId: racer.id, isPlayer: racer.isPlayer, x: racer.x, z: racer.z, value, count: goods.length, rungUp: racer.rungUp,
    });
  }

  function closeTheDoors(state) {
    richestFirst(state.racers).forEach((racer, i) => {
      racer.finished = true;
      racer.finishTime = state.raceElapsedSec;
      racer.finishOrder = i + 1;
      racer.finishMultiplier = 1;
      racer.finalGoodsValue = racer.rungUp + getBasketValue(racer.basket);
      racer.finalTotalDue = moneyNow(racer);
    });
    state.finishCount = state.racers.length;
    state.gateClosed = true;
  }

  function afterTick(state) {
    if (state.gateClosed) return;
    for (const racer of state.racers) if (racer.lap - 1 > racer.tillTrips) ringUp(state, racer);
    const secLeft = SPREE.seconds - state.raceElapsedSec;
    if (secLeft <= SPREE.lastCallSec && !state.spree.lastCallMade) {
      state.spree.lastCallMade = true;
      state.eventsQueue.push({ type: 'last-call', secLeft: SPREE.lastCallSec });
    }
    if (secLeft <= 0) closeTheDoors(state);
  }

  // finishOrder is already the order of the money
  function standings(state, toRow) {
    return state.racers.map((racer) => ({ ...toRow(racer), tillTrips: racer.tillTrips })).sort((a, b) => a.finishOrder - b.finishOrder);
  }

  function hudFields({ racers, player, raceElapsedSec }) {
    const order = richestFirst(racers);
    const rank = order.indexOf(player) + 1;
    const next = order[rank === 1 ? 1 : rank - 2];
    const gap = Math.abs(moneyNow(next) - moneyNow(player));
    return {
      rank,
      gapText: rank === 1 ? `$${gap} AHEAD` : `$${gap} BEHIND`,
      spree: {
        secLeft: Math.max(0, Math.ceil(SPREE.seconds - raceElapsedSec)),
        isLastCall: SPREE.seconds - raceElapsedSec <= SPREE.lastCallSec,
        rungUp: player.rungUp,
        inCart: getBasketValue(player.basket),
        total: moneyNow(player),
        order,
      },
    };
  }

  function receiptFields({ player }) {
    const spree = { trips: player.tillTrips, rungUp: player.rungUp, leftInCart: getBasketValue(player.basket) };
    return { mode: 'spree', spree, items: printedGoods([...player.soldGoods, ...player.basket.items]) };
  }

  return { totalLaps: NO_FINAL_LAP, emptiesAtTill: true, openRace, afterTick, standings, hudFields, receiptFields };
}
