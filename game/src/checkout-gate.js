// Live standings, checkout line crossing, gate closure, and fast-forwarding remaining carts.

import { computeCheckoutMultiplier, computeTotalDue } from './time-multiplier.js';
import { getBasketValue } from './cart-load.js';
import { MULTIPLIER } from './physics-tuning.js';

const PARKED_INPUT = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false });

export function updateRankings(state) {
  const sorted = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((r, idx) => {
    r.liveRank = idx + 1;
  });
}

export function finishRacer(state, racer, atTime) {
  if (racer.finished) return;
  state.finishCount += 1;
  const isFirst = state.firstFinishTime === null;
  if (isFirst) state.firstFinishTime = atTime;
  const elapsedSinceFirst = atTime - state.firstFinishTime;

  racer.finished = true;
  racer.finishTime = atTime;
  racer.finishOrder = state.finishCount;
  racer.finishMultiplier = computeCheckoutMultiplier(elapsedSinceFirst, isFirst);
  racer.finalGoodsValue = getBasketValue(racer.basket);
  racer.finalTotalDue = computeTotalDue(racer.finalGoodsValue, racer.finishMultiplier);

  state.eventsQueue.push({
    type: 'racer-finish',
    racerId: racer.id,
    isPlayer: racer.isPlayer,
    finishOrder: racer.finishOrder,
    multiplier: racer.finishMultiplier,
    goodsValue: racer.finalGoodsValue,
    totalDue: racer.finalTotalDue,
  });
}

export function closeCheckoutGate(state) {
  if (
    state.firstFinishTime === null ||
    state.raceElapsedSec - state.firstFinishTime < MULTIPLIER.gateCloseSec
  ) {
    return;
  }
  state.gateClosed = true;
  for (const r of state.racers) {
    if (!r.finished) {
      r.finished = true;
      r.timedOut = true;
      r.finishTime = state.raceElapsedSec;
      r.finishOrder = ++state.finishCount;
      r.finishMultiplier = MULTIPLIER.floor;
      r.finalGoodsValue = getBasketValue(r.basket);
      r.finalTotalDue = computeTotalDue(r.finalGoodsValue, r.finishMultiplier);
    }
  }
}

// Once the player has crossed, the rest of the field is settled by running the very same
// simulation forward (player parked, finished carts untouchable) until everyone is through
// or the checkout gate closes. Deterministic, uses the shared seeded rng, conserves goods.
export function fastForwardToCheckout(
  state,
  simulateRacingTick,
  dt,
  maxTicks = Math.ceil((MULTIPLIER.gateCloseSec + 2) / dt)
) {
  let guard = 0;
  while (!state.gateClosed && state.racers.some((r) => !r.finished) && guard < maxTicks) {
    state.eventsQueue = [];
    state.tick += 1;
    state.fastForwardTicks += 1;
    simulateRacingTick(PARKED_INPUT, dt);
    guard += 1;
  }
}
