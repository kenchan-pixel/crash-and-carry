// The signature of the game, bottom centre: GOODS x THE MULTIPLIER OF THIS MOMENT = WHAT YOU WOULD PAY NOW.
// Taking the lead makes the burst jump to a golden x5; every second behind makes it smaller.

import { createCountUp, pop, shake } from './card-motion.js';
import { priceBurst } from './price-burst.js';
import { dollars, findParts, print, times } from './price-lettering.js';
import { MULTIPLIER } from './tuning.js';

const SMALLEST_BURST = 0.7;

export function burstSize(multiplier) {
  const share = (multiplier - MULTIPLIER.floor) / (MULTIPLIER.trailingStart - MULTIPLIER.floor);
  return Number((SMALLEST_BURST + (1 - SMALLEST_BURST) * Math.min(1.35, share)).toFixed(2));
}

export function createTotalDueSum(corner) {
  corner.innerHTML = `
    <div class="total-due-sum paper-card torn-top" data-part="sum">
      <div class="sum-part"><span class="sum-goods" data-part="goods"></span><span class="print-label">GOODS</span></div>
      <div class="sum-burst" data-part="burst"><div data-part="star">${priceBurst()}<b data-part="multiplier"></b></div></div>
      <span class="sum-equals">=</span>
      <div class="sum-part"><span class="sum-total" data-part="total"></span><span class="print-label">AT THE TILL NOW</span></div>
    </div>`;
  const parts = findParts(corner);
  const goods = createCountUp();
  const total = createCountUp();
  let shownMultiplier = null;

  function showMultiplier(multiplier) {
    if (multiplier === shownMultiplier) return;
    const isLeading = multiplier === MULTIPLIER.firstAcross;
    if (shownMultiplier !== null) {
      if (multiplier > shownMultiplier) pop(parts.star, isLeading ? 1.6 : 1.2, isLeading ? 520 : 300);
      else shake(parts.star);
    }
    shownMultiplier = multiplier;
    print(parts.multiplier, times(multiplier));
    parts.burst.style.transform = `scale(${burstSize(multiplier)})`;
    parts.burst.classList.toggle('is-fraction', !Number.isInteger(multiplier));
    parts.sum.classList.toggle('is-leading', isLeading);
  }

  // now: the player's line of the live totals, see live-totals.js
  function update(now, { multiplierDropping }, dt) {
    showMultiplier(now.multiplier);
    print(parts.goods, dollars(goods.towards(now.goodsValue, dt)));
    print(parts.total, dollars(total.towards(now.total, dt)));
    parts.sum.classList.toggle('is-dropping', multiplierDropping);
    parts.sum.classList.toggle('is-wide', now.goodsValue >= 1000);
  }

  function reset() {
    shownMultiplier = null;
    goods.reset();
    total.reset();
  }

  return { update, reset };
}
