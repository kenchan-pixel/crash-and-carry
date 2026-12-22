// The signature of the game, bottom centre: GOODS x IF YOU CROSS NOW = TOTAL DUE.

import { priceBurst } from './price-burst.js';
import { dollars, findParts, print, times } from './price-lettering.js';

export function createTotalDueSum(corner) {
  corner.innerHTML = `
    <div class="total-due-sum paper-card torn-top" data-part="sum">
      <div class="sum-part"><span class="sum-goods" data-part="goods"></span><span class="print-label">GOODS</span></div>
      <div class="sum-part">
        <div class="sum-burst" data-part="burst">${priceBurst()}<b data-part="multiplier"></b></div>
        <span class="print-label">IF YOU CROSS NOW</span>
      </div>
      <div class="sum-part"><span class="sum-total" data-part="total"></span><span class="print-label">TOTAL DUE</span></div>
    </div>`;
  const parts = findParts(corner);

  function update({ goodsValue, multiplier, multiplierDropping, totalDue }) {
    print(parts.goods, dollars(goodsValue));
    print(parts.multiplier, times(multiplier));
    print(parts.total, `= ${totalDue}`);
    parts.burst.classList.toggle('is-fraction', !Number.isInteger(multiplier));
    parts.sum.classList.toggle('is-dropping', multiplierDropping);
    parts.sum.classList.toggle('is-wide', goodsValue >= 1000);
  }

  return { update };
}
