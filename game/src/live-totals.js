// What every shopper would pay if the race were settled this very moment: the goods in the cart times the
// multiplier the gaps of now would give them. The leader on the track has the x5; everyone else starts at x3
// and loses half a point for each second behind, by the same rule the till uses in time-multiplier.js.

import { getBasketValue } from './cart-load.js';
import { computeCheckoutMultiplier, computeTotalDue } from './time-multiplier.js';

export const GAP_SPEED = 24; // m/s: turns metres behind the leader into seconds
const GAP_EASE_SEC = 0.6;
const STEP_MARGIN_SEC = 0.12; // a gap this close to the next step of the multiplier does not change it yet
const LEAD_MARGIN = 1; // metres a cart must be ahead before it takes over the x5 on screen

export function settleNow(goodsValue, gapSec, isLeader) {
  const multiplier = computeCheckoutMultiplier(gapSec, isLeader);
  return { goodsValue, multiplier, total: computeTotalDue(goodsValue, multiplier) };
}

export function leaderOf(racers) {
  return racers.reduce((best, racer) => (racer.liveRank < best.liveRank ? racer : best));
}

// Once somebody is through the checkout the clock runs: the rest are that late already and still have to drive in.
export function secondsBehind(racer, leader, { raceSec, firstFinishTime, finishLineAt }) {
  if (firstFinishTime === null) return Math.max(0, leader.totalProgress - racer.totalProgress) / GAP_SPEED;
  return raceSec - firstFinishTime + Math.max(0, finishLineAt - racer.totalProgress) / GAP_SPEED;
}

function paidAtTill(racer) {
  return { goodsValue: racer.finalGoodsValue, multiplier: racer.finishMultiplier, total: racer.finalTotalDue };
}

// racers -> [{ racer, goodsValue, multiplier, total }]
export function readLiveTotals(racers, race) {
  const leader = leaderOf(racers);
  return racers.map((racer) => ({
    racer,
    ...(racer.finished
      ? paidAtTill(racer)
      : settleNow(getBasketValue(racer.basket), secondsBehind(racer, leader, race), racer === leader)),
  }));
}

// The same for the screen, where nothing may flicker: gaps are eased and steps are held on to.
export function createLiveTotals() {
  const held = new Map(); // racer id -> { gapSec, multiplier }
  let leader = null;
  let lastSec = 0;

  function chooseLeader(racers) {
    const ahead = leaderOf(racers);
    const isStillRacing = racers.includes(leader) && !ahead.finished;
    if (!isStillRacing || ahead.totalProgress - leader.totalProgress > LEAD_MARGIN) leader = ahead;
  }

  function easeGap(racer, race, ease) {
    const gapSec = racer === leader ? 0 : secondsBehind(racer, leader, race);
    const before = held.get(racer.id);
    if (!before) return { gapSec };
    return { gapSec: before.gapSec + (gapSec - before.gapSec) * ease, multiplier: before.multiplier };
  }

  function read(racers, race) {
    const dt = race.raceSec - lastSec;
    lastSec = race.raceSec;
    if (dt < 0) held.clear();
    chooseLeader(racers);
    const ease = 1 - Math.exp(-Math.max(0, dt) / GAP_EASE_SEC);
    return racers.map((racer) => {
      if (racer.finished) return { racer, ...paidAtTill(racer) };
      const goodsValue = getBasketValue(racer.basket);
      const isLeader = racer === leader;
      const now = easeGap(racer, race, ease);
      const lowest = computeCheckoutMultiplier(now.gapSec + STEP_MARGIN_SEC, false);
      const highest = computeCheckoutMultiplier(Math.max(0, now.gapSec - STEP_MARGIN_SEC), false);
      const canHold = !isLeader && now.multiplier >= lowest && now.multiplier <= highest;
      const settled = settleNow(goodsValue, now.gapSec, isLeader);
      const multiplier = canHold ? now.multiplier : settled.multiplier;
      held.set(racer.id, { gapSec: now.gapSec, multiplier });
      return { racer, goodsValue, multiplier, total: computeTotalDue(goodsValue, multiplier) };
    });
  }

  return { read };
}
