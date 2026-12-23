// Signature TOTAL DUE scoring: remaining goods value x checkout time multiplier.
// 1st across = x5; once 1st crosses, everyone else starts at x3 and drops 0.5/sec down to x1.
// What the race shows before that is worked out in live-totals.js with the same rule.

import { MULTIPLIER } from './physics-tuning.js';

export function computeCheckoutMultiplier(elapsedSinceFirstSec, isFirstAcross) {
  if (isFirstAcross) return MULTIPLIER.firstAcross;
  if (elapsedSinceFirstSec === null || elapsedSinceFirstSec === undefined || elapsedSinceFirstSec < 0) {
    return MULTIPLIER.firstAcross;
  }
  // Tick cleanly every 0.5s (-0.25 per 0.5s = -0.5 per second) so HUD star & receipt stay crisp
  const halfSecSteps = Math.floor(elapsedSinceFirstSec * 2);
  const value = MULTIPLIER.trailingStart - halfSecSteps * (MULTIPLIER.decayPerSec * 0.5);
  return Math.max(MULTIPLIER.floor, Number(value.toFixed(2)));
}

export function computeTotalDue(goodsValue, multiplier) {
  if (goodsValue <= 0) return 0;
  return Math.round(goodsValue * multiplier);
}

export function sortFinalStandings(entries) {
  return [...entries].sort((a, b) => {
    if (b.totalDue !== a.totalDue) return b.totalDue - a.totalDue;
    const ta = a.finishTime ?? Infinity;
    const tb = b.finishTime ?? Infinity;
    if (ta !== tb) return ta - tb;
    return b.goodsValue - a.goodsValue;
  });
}

export function computeStampsEarned(totalDue, shoppingListDone) {
  let stamps = 0;
  if (totalDue >= 500) stamps = 3;
  else if (totalDue >= 250) stamps = 2;
  else if (totalDue >= 100) stamps = 1;
  if (shoppingListDone) stamps += 1;
  return stamps;
}
