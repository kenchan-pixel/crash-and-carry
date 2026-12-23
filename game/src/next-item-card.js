// Bottom-right card: the good on top of the cart, what throwing it does, and the two below it. The pictures
// slide when the top of the stack changes, so a swap or a throw can be followed with half an eye.

import { getGoodPrice } from './cart-load.js';
import { goodsPicture } from './goods-pictures.js';
import { dollars, findParts, print } from './price-lettering.js';
import { GOODS_CATALOG } from './tuning.js';

export const THROW_EFFECTS = Object.freeze({
  tv: { name: 'TV', effect: 'BLOCKS 1 HIT' },
  watermelon: { name: 'MELON', effect: 'ROLLS & SPINS', goesBack: true },
  soda: { name: 'SODA', effect: 'BOOST' },
  oil: { name: 'OIL', effect: 'SLICK' },
  tp: { name: 'ROLL', effect: 'SLOWS' },
  turkey: { name: 'TURKEY', effect: 'PIERCES 2', goesBack: true },
  flour: { name: 'FLOUR', effect: 'SLOW CLOUD' },
  vacuum: { name: 'VACUUM', effect: 'PULLS GOODS' },
});

const EXPLAINS_SEC = 4; // of the race, each time another kind of good comes to the top
const PLACES = ['top', 'second', 'third'];

export function createNextItemCard(corner, keyFor) {
  corner.innerHTML = `
    <div class="next-good paper-card" data-part="card">
      <div class="next-good-picture"></div>
      <div class="next-good-words">
        <span class="next-good-name" data-part="name"></span>
        <span class="next-good-effect" data-part="effect"></span>
        <div class="next-good-keys" data-part="keys">
          <span data-part="throwRow"><span class="key-cap" data-part="throwKey"></span><span data-part="throwWord">THROW</span></span>
          <span data-part="swapRow"><span class="key-cap" data-part="swapKey"></span>SWAP</span>
        </div>
      </div>
      <i class="goods-below-slot goods-below-slot--second"></i><i class="goods-below-slot goods-below-slot--third"></i>
      <div class="next-good-stack" data-part="stack"></div>
      <span class="next-good-price" data-part="price"></span>
      <div class="next-good-does" data-part="does" hidden></div>
    </div>`;
  const parts = findParts(corner);
  const pictures = new Map(); // uid -> picture on the card
  let shownStack = null;
  let explained = null;
  let explainsFor = 0;

  function pictureOf(good) {
    const picture = document.createElement('div');
    picture.className = 'stacked-good is-landing';
    picture.innerHTML = goodsPicture(good.goodId, good.golden);
    parts.stack.append(picture);
    return picture;
  }

  function slidePictures(goods) {
    const isFirstPrint = pictures.size === 0;
    const uids = new Set(goods.map(({ uid }) => uid));
    for (const [uid, picture] of pictures) {
      if (uids.has(uid)) continue;
      pictures.delete(uid);
      picture.dataset.place = picture.dataset.place === 'top' ? 'thrown' : 'below';
      window.setTimeout(() => picture.remove(), 240);
    }
    for (const good of goods) if (!pictures.has(good.uid)) pictures.set(good.uid, pictureOf(good));
    if (!isFirstPrint) void parts.stack.offsetWidth; // so a new good is seen landing; the stack changes only now and then
    goods.forEach((good, i) => {
      const picture = pictures.get(good.uid);
      picture.dataset.place = PLACES[i];
      picture.classList.remove('is-landing');
    });
  }

  function showKeys(aimBack) {
    print(parts.throwKey, keyFor('throw'));
    print(parts.swapKey, keyFor('swap'));
    print(parts.throwWord, aimBack ? 'BACK' : 'THROW');
    parts.throwRow.classList.toggle('is-aiming-back', aimBack);
  }

  function explain(top, dt) {
    if (top?.goodId !== explained) {
      explained = top?.goodId;
      explainsFor = EXPLAINS_SEC;
      if (top) print(parts.does, GOODS_CATALOG[top.goodId].does);
    } else explainsFor -= dt;
    parts.does.hidden = !top || explainsFor <= 0;
  }

  function update({ basketItems, aimBack = false }, dt) {
    showKeys(aimBack && Boolean(THROW_EFFECTS[basketItems.at(-1)?.goodId]?.goesBack));
    const goods = basketItems.slice(-3).reverse();
    explain(goods[0], dt);
    const stack = goods.map(({ uid }) => uid).join();
    if (stack === shownStack) return;
    shownStack = stack;

    slidePictures(goods);
    const [top] = goods;
    parts.card.classList.toggle('is-golden', Boolean(top?.golden));
    parts.card.classList.toggle('is-empty', !top);
    parts.price.hidden = parts.keys.hidden = !top;
    parts.swapRow.hidden = goods.length < 2;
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
