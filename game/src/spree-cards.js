// The two cards of the 90 SECOND SPREE: who has the most money, under the place card, and the till at the bottom
// with what is still in the cart and what is safely rung up.

import { createCountUp, pop } from './card-motion.js';
import { moneyNow } from './ninety-second-spree.js';
import { dollars, findParts, print } from './price-lettering.js';
import { createSlidingRows } from './sliding-rows.js';
import { SIM } from './tuning.js';

const ROWS = 5;

// The richest four and the player, who takes the last row when they are not among them.
export function pickRichest(order) {
  const rows = order.map((racer, i) => ({ racer, place: i + 1 }));
  const shown = rows.slice(0, ROWS);
  if (!shown.some(({ racer }) => racer.isPlayer)) shown[ROWS - 1] = rows.find(({ racer }) => racer.isPlayer);
  return shown;
}

export function createSpreeCards({ orderCard, tillCorner }) {
  orderCard.innerHTML = '<div class="basket-count-head" data-part="head"></div><div data-part="rows"></div>';
  const order = findParts(orderCard);
  const rows = createSlidingRows(order.rows, SIM.racerCount);
  orderCard.style.setProperty('--rows', ROWS);

  tillCorner.innerHTML = `
    <div class="total-due-sum spree-till paper-card torn-top" data-part="sum">
      <div class="sum-part"><span class="sum-goods" data-part="inCart"></span><span class="print-label">IN YOUR CART</span></div>
      <span class="sum-equals">+</span>
      <div class="sum-part"><span class="sum-total" data-part="rungUp"></span><span class="print-label">RUNG UP</span></div>
    </div>`;
  const till = findParts(tillCorner);
  const inCart = createCountUp();
  const rungUp = createCountUp();
  let shownRungUp = 0;

  function update({ spree }, dt) {
    print(order.head, spree.isLastCall ? 'LAST CALL: GET TO THE TILL!' : 'THE MOST MONEY WINS');
    order.head.classList.toggle('is-counting', spree.isLastCall);
    rows.show(pickRichest(spree.order).map((row) => ({ ...row, value: moneyNow(row.racer) })), dt);
    if (spree.rungUp > shownRungUp) pop(till.rungUp, 1.5, 520);
    shownRungUp = spree.rungUp;
    print(till.inCart, dollars(inCart.towards(spree.inCart, dt)));
    print(till.rungUp, dollars(rungUp.towards(spree.rungUp, dt)));
  }

  function reset() {
    rows.reset();
    inCart.reset();
    rungUp.reset();
    shownRungUp = 0;
  }

  return { update, reset };
}
