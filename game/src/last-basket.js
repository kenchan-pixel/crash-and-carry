// LAST BASKET: four laps, eight carts. After each of the first three laps the two baskets worth least are
// sent home and half of the empty shelf spots are filled again. The last lap is a plain race between two.
//
// These are house rules for race-rules.js: it calls openRace once, afterTick at the end of every racing tick,
// and asks for standings, hudFields and receiptFields when somebody wants to read them.

import { getBasketValue } from './cart-load.js';
import { createDriftState } from './drift-boost.js';
import { forceSeatImmediately } from './push-start.js';
import { createSeededRandom } from './seeded-random.js';
import { restockShelves } from './shelf-stock.js';
import { computeTotalDue, sortFinalStandings } from './time-multiplier.js';
import { MULTIPLIER } from './tuning.js';

export const LAST_BASKET = Object.freeze({
  laps: 4,
  playerGridIndex: 3, // fourth away: from the back row the shelves are bare before the first count
  cartsOutPerCount: 2,
  countWaitSec: 12, // after the first cart of a lap crosses, the others have this long to follow
  restockShare: 0.5,
  warnAfter: 0.4, // share of a lap: a player who would go home now still has road left to fill up
  rivalAppetite: 14, // rivals who shop light in a normal race would only ever lose here
});

// Lowest basket first. Of two equal baskets the one further back on the track goes first.
export function lowestBaskets(racers) {
  return [...racers].sort((a, b) => getBasketValue(a.basket) - getBasketValue(b.basket) || a.totalProgress - b.totalProgress);
}

export function cartsInDanger(racers) {
  return racers.length > LAST_BASKET.cartsOutPerCount ? lowestBaskets(racers).slice(0, LAST_BASKET.cartsOutPerCount) : [];
}

function hungrier(spec) {
  return {
    ...spec,
    targetLoad: Math.max(LAST_BASKET.rivalAppetite, spec.targetLoad),
    temperament: spec.temperament === 'late-sweeper' ? 'balanced' : spec.temperament,
  };
}

function parkForGood(racer) {
  racer.speed = 0;
  racer.spinTimer = 0;
  racer.spinVisualAngle = 0;
  racer.shieldActive = false;
  racer.drift = createDriftState();
  forceSeatImmediately(racer.push);
}

export function createLastBasket() {
  const rules = {
    totalLaps: LAST_BASKET.laps,
    fillsShelvesItself: true,
    playerGridIndex: LAST_BASKET.playerGridIndex,
    openRace, afterTick, allRacers, standings, hudFields, receiptFields,
  };

  function openRace(state) {
    for (const racer of state.racers) if (!racer.isPlayer) racer.spec = hungrier(racer.spec);
    // round: the lap whose baskets are counted next. knockedOut: worst place first.
    state.lastBasket = { round: 1, countStartedAt: null, knockedOut: [], warnedRound: 0 };
  }

  // What a cart that would go home must be worth to stay: as much as the lightest basket that is safe,
  // and a dollar more unless it is further along than that cart, because then it wins the tie.
  function worthToStay(state, racer) {
    const lightestSafe = lowestBaskets(state.racers)[LAST_BASKET.cartsOutPerCount];
    return getBasketValue(lightestSafe.basket) + (racer.totalProgress > lightestSafe.totalProgress ? 0 : 1);
  }

  // Once a lap, so that nobody is sent home without having heard why.
  function warnPlayer(state) {
    const { lastBasket: count, player, circuit } = state;
    if (count.warnedRound === count.round || player.finished || player.lap !== count.round) return;
    // Distance raced, not the spot on the track: a cart rolling back over the line at the start stands near its end.
    const warnFrom = circuit.spline.totalLength * (count.round - 1 + LAST_BASKET.warnAfter);
    if (player.totalProgress < warnFrom || !cartsInDanger(state.racers).includes(player)) return;
    count.warnedRound = count.round;
    state.eventsQueue.push({ type: 'basket-in-danger', round: count.round, needs: worthToStay(state, player) - getBasketValue(player.basket) });
  }

  function afterTick(state) {
    const count = state.lastBasket;
    if (count.round >= LAST_BASKET.laps) return;
    warnPlayer(state);
    const across = state.racers.filter((racer) => racer.lap > count.round).length;
    if (across === 0) return;
    if (count.countStartedAt === null) {
      count.countStartedAt = state.raceElapsedSec;
      state.eventsQueue.push({ type: 'basket-count-started', round: count.round });
    }
    const waited = state.raceElapsedSec - count.countStartedAt;
    if (across === state.racers.length || waited >= LAST_BASKET.countWaitSec) sendHomeLowest(state);
  }

  function sendHomeLowest(state) {
    const count = state.lastBasket;
    const out = cartsInDanger(state.racers);
    for (const racer of out) racer.neededToStay = worthToStay(state, racer);
    for (const racer of out) {
      const place = state.racers.length;
      parkForGood(racer);
      racer.finished = true;
      racer.outAfterLap = count.round;
      racer.finishTime = state.raceElapsedSec;
      racer.finishOrder = place;
      racer.liveRank = place;
      racer.finishMultiplier = MULTIPLIER.floor;
      racer.finalGoodsValue = getBasketValue(racer.basket);
      racer.finalTotalDue = computeTotalDue(racer.finalGoodsValue, racer.finishMultiplier);
      state.racers.splice(state.racers.indexOf(racer), 1);
      count.knockedOut.push(racer);
    }
    const restocked = restockShelves(state.stock, LAST_BASKET.restockShare, createSeededRandom(state.seed * 7919 + count.round));
    state.eventsQueue.push({
      type: 'baskets-counted',
      round: count.round,
      cartsLeft: state.racers.length,
      restocked,
      out: out.map(({ id, name, isPlayer, x, z, finalGoodsValue }) => ({ racerId: id, name, isPlayer, x, z, goodsValue: finalGoodsValue })),
    });
    count.round += 1;
    count.countStartedAt = null;
  }

  function allRacers(state) {
    return [...state.racers, ...state.lastBasket.knockedOut];
  }

  // The last two are ranked by what they pay at the till; everyone else by how long their basket lasted.
  function standings(state, toRow) {
    const survivors = sortFinalStandings(state.racers.map(toRow));
    const out = state.lastBasket.knockedOut.map((racer) => ({ ...toRow(racer), outAfterLap: racer.outAfterLap }));
    return [...survivors, ...out.reverse()];
  }

  function hudFields(state) {
    const { round, countStartedAt } = state.lastBasket;
    const isShowdown = round >= LAST_BASKET.laps;
    const { player } = state;
    const fields = {
      lastBasket: {
        isShowdown,
        countingSecLeft: countStartedAt === null ? null : Math.max(0, Math.ceil(LAST_BASKET.countWaitSec - (state.raceElapsedSec - countStartedAt))),
      },
    };
    if (isShowdown || player.finished) return fields;
    const order = lowestBaskets(state.racers);
    const playerValue = getBasketValue(player.basket);
    const isInDanger = order.indexOf(player) < LAST_BASKET.cartsOutPerCount;
    fields.lastBasket.playerInDanger = isInDanger;
    if (isInDanger) {
      fields.gapText = `NEED $${worthToStay(state, player) - playerValue} MORE`;
    } else {
      const lead = playerValue - getBasketValue(order[LAST_BASKET.cartsOutPerCount - 1].basket);
      fields.gapText = lead > 0 ? `SAFE BY $${lead}` : 'TIED: STAY AHEAD';
    }
    return fields;
  }

  function receiptFields(state) {
    return { mode: 'last-basket', outAfterLap: state.player.outAfterLap ?? null, neededToStay: state.player.neededToStay ?? null };
  }

  return rules;
}
