// Bottom-right card: the good on top of the cart, what throwing it does, and the two below it.

import { getGoodPrice } from './cart-load.js';
import { goodsPicture } from './goods-pictures.js';
import { dollars, findParts, print } from './price-lettering.js';

export const THROW_EFFECTS = Object.freeze({
  tv: { name: 'TV', effect: 'BLOCKS 1 HIT' },
  watermelon: { name: 'MELON', effect: 'ROLLS & SPINS' },
  soda: { name: 'SODA', effect: 'BOOST' },
  oil: { name: 'OIL', effect: 'SLICK' },
  tp: { name: 'ROLL', effect: 'SLOWS' },
  turkey: { name: 'TURKEY', effect: 'PIERCES 2' },
  flour: { name: 'FLOUR', effect: 'SLOW CLOUD' },
  vacuum: { name: 'VACUUM', effect: 'PULLS GOODS' },
});

export function createNextItemCard(corner, keyFor) {
  corner.innerHTML = `
    <div class="next-good paper-card" data-part="card">
      <div class="next-good-picture"><div data-part="picture"></div><span class="next-good-price" data-part="price"></span></div>
      <div class="next-good-words">
        <span class="next-good-name" data-part="name"></span>
        <span class="next-good-effect"><span class="key-cap" data-part="key"></span><span data-part="effect"></span></span>
        <div class="goods-below" data-part="below">
          <span class="print-label">THEN</span>
          <div class="goods-below-slot" data-part="second"></div>
          <div class="goods-below-slot" data-part="third"></div>
        </div>
      </div>
    </div>`;
  const parts = findParts(corner);
  let shownStack = null;

  function update(basketItems) {
    print(parts.key, keyFor('throw'));
    const [top, second, third] = basketItems.slice(-3).reverse();
    const stack = basketItems.slice(-3).map((item) => `${item.goodId}${item.golden}`).join();
    if (stack === shownStack) return;
    shownStack = stack;

    parts.card.classList.toggle('is-golden', Boolean(top?.golden));
    parts.key.hidden = !top;
    parts.price.hidden = !top;
    parts.below.hidden = !second;
    parts.third.hidden = !third;
    parts.picture.innerHTML = top ? goodsPicture(top.goodId) : '';
    parts.second.innerHTML = second ? goodsPicture(second.goodId, second.golden) : '';
    parts.third.innerHTML = third ? goodsPicture(third.goodId, third.golden) : '';
    if (!top) {
      print(parts.name, 'EMPTY');
      print(parts.effect, 'GRAB SOME GOODS');
      return;
    }
    const { name, effect } = THROW_EFFECTS[top.goodId];
    print(parts.name, top.golden ? `GOLD ${name}` : name);
    print(parts.effect, effect);
    print(parts.price, dollars(getGoodPrice(top)));
  }

  return { update };
}
