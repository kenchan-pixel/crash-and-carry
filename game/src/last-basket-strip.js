// LAST BASKET card under the place card: every cart still in, richest basket on top, the two that would be
// sent home now printed in red at the bottom.

import { getBasketValue } from './cart-load.js';
import { cartsInDanger, lowestBaskets } from './last-basket.js';
import { findParts, print } from './price-lettering.js';
import { createSlidingRows } from './sliding-rows.js';
import { SIM } from './tuning.js';

function headline({ isShowdown, countingSecLeft }, cartsLeft) {
  if (isShowdown) return 'LAST 2: CHECK OUT!';
  return countingSecLeft === null ? `${cartsLeft} LEFT: LOWEST 2 GO` : `COUNTING IN ${countingSecLeft}`;
}

export function createLastBasketStrip(card) {
  card.innerHTML = '<div class="basket-count-head" data-part="head"></div><div data-part="rows"></div>';
  const parts = findParts(card);
  const rows = createSlidingRows(parts.rows, SIM.racerCount);

  function update({ lastBasket, racers }, dt) {
    print(parts.head, headline(lastBasket, racers.length));
    parts.head.classList.toggle('is-counting', lastBasket.countingSecLeft !== null);
    const inDanger = cartsInDanger(racers);
    card.style.setProperty('--rows', racers.length);
    rows.show(
      lowestBaskets(racers).reverse().map((racer, i) => ({
        racer, place: i + 1, value: getBasketValue(racer.basket), isDanger: inDanger.includes(racer),
      })),
      dt
    );
  }

  return { update, reset: rows.reset };
}
