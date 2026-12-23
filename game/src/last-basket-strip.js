// LAST BASKET card under the place card: every cart still in, richest basket on top, the two that would be
// sent home now printed in red at the bottom.

import { getBasketValue } from './cart-load.js';
import { cartsInDanger, lowestBaskets } from './last-basket.js';
import { dollars, findParts, print, shortName } from './price-lettering.js';
import { inkOf } from './standings-strip.js';
import { SIM } from './tuning.js';

function headline({ isShowdown, countingSecLeft }, cartsLeft) {
  if (isShowdown) return 'LAST 2: CHECK OUT!';
  return countingSecLeft === null ? `${cartsLeft} LEFT: LOWEST 2 GO` : `COUNTING IN ${countingSecLeft}`;
}

export function createLastBasketStrip(card) {
  card.innerHTML = `<div class="basket-count-head" data-part="head"></div>${`<div class="order-row">
      <span data-part="place"></span><i class="order-chip" data-part="chip"></i>
      <span class="order-name" data-part="name"></span><span class="order-value" data-part="value"></span>
    </div>`.repeat(SIM.racerCount)}`;
  const head = findParts(card).head;
  const rows = [...card.querySelectorAll('.order-row')].map((row) => ({ row, ...findParts(row) }));

  function update({ lastBasket, racers }) {
    print(head, headline(lastBasket, racers.length));
    head.classList.toggle('is-counting', lastBasket.countingSecLeft !== null);
    const order = lowestBaskets(racers).reverse();
    const inDanger = cartsInDanger(racers);
    rows.forEach(({ row, place, chip, name, value }, i) => {
      const racer = order[i];
      row.hidden = !racer;
      if (!racer) return;
      row.classList.toggle('is-player', racer.isPlayer);
      row.classList.toggle('is-danger', inDanger.includes(racer));
      print(place, i + 1);
      print(name, shortName(racer.name));
      print(value, dollars(getBasketValue(racer.basket)));
      chip.style.background = inkOf(racer);
    });
  }

  return { update };
}
