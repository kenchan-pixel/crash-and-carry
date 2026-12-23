// MY CART: pick one of the eight carts, turn its stamps into better parts and dress it up.
// The cart itself turns on its stand beside the card (showroom-cart.js), so every change is seen at once.

import { play, pop, shake } from './card-motion.js';
import { cartLevel, isFullyUpgraded, upgradesReady } from './cart-level.js';
import { shopperOf } from './cart-style.js';
import { stylePages } from './dress-up-page.js';
import { shortName } from './price-lettering.js';
import { loyaltyStamp } from './printed-stamps.js';
import { SHOPPER_PERKS } from './shopper-perks.js';
import { RACERS } from './shopper-roster.js';
import { MAX_UPGRADE_LEVEL, STAMPS_PER_ROW, UPGRADE_SPECS, applyStampUpgrade, getStampCardView } from './stamp-card.js';

const TURN_PER_PIXEL = 0.011;

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

function cartTab({ id, name, number, colorHex }, { chosenCart, carts }) {
  const ready = upgradesReady(carts[id]) > 0;
  return `<button type="button" class="cart-tab" data-cart="${id}" aria-pressed="${id === chosenCart}" aria-label="${name}">
      <i style="background:${css(colorHex)}">${number}</i><b>${shortName(name)}</b><span>LEVEL ${cartLevel(carts[id])}</span>
      ${ready ? '<em aria-label="UPGRADE READY">+</em>' : ''}
    </button>`;
}

function stampRow(progress) {
  const { unspent, currentRowFilled } = getStampCardView(progress);
  const ready = upgradesReady(progress);
  const held = ready > 0
    ? `<strong>${unspent} STAMPS: PICK ${ready > 1 ? `${ready} UPGRADES` : 'AN UPGRADE'}</strong>`
    : `<b>${isFullyUpgraded(progress) ? 'EVERY PART IS AS GOOD AS IT GETS' : `${currentRowFilled} OF ${STAMPS_PER_ROW} STAMPS`}</b>`;
  return `<div class="cart-stamps${ready ? ' is-ready' : ''}"><div>${Array.from({ length: STAMPS_PER_ROW }, (_, i) => loyaltyStamp(i, i < currentRowFilled, '')).join('')}</div>${held}</div>`;
}

function cartName(progress) {
  const { id, name, number } = shopperOf(progress);
  const perk = SHOPPER_PERKS[id];
  return `<div class="cart-name">
      <h2>${name}</h2><i>NO. ${number}</i>
      ${perk ? `<p><b>${perk.label}</b><span>${perk.text}</span></p>` : ''}
    </div>`;
}

const pips = (level) => `<span class="part-pips" aria-label="LEVEL ${level} OF ${MAX_UPGRADE_LEVEL}">${Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) => `<i${i < level ? ' class="is-on"' : ''}></i>`).join('')}</span>`;

function partRow([slot, level], isReady) {
  const { label, gives } = UPGRADE_SPECS[slot];
  const isMax = level >= MAX_UPGRADE_LEVEL;
  const canBuy = isReady && !isMax;
  const next = isMax ? '<span class="part-next is-max">TOP LEVEL</span>' : `<span class="part-next"><small>LEVEL ${level + 1}</small>${gives(level + 1)}</span>`;
  return `<button type="button" class="part-row" data-slot="${slot}"${canBuy ? '' : ' disabled'}>
      <span class="part-name"><b>${label}</b>${pips(level)}</span>
      <span class="part-now"><small>NOW</small>${level === 0 ? 'STANDARD PART' : gives(level)}</span>
      ${next}${canBuy ? '<em>GET IT</em>' : ''}
    </button>`;
}

function partsPage(progress) {
  const isReady = upgradesReady(progress) > 0;
  const note = isReady ? 'PICK A PART: IT COSTS 6 STAMPS' : 'STAMPS YOU EARN IN A RACE GO TO THE CART YOU DROVE';
  return `<div class="part-rows">${Object.entries(progress.upgrades).map((entry) => partRow(entry, isReady)).join('')}</div><p class="garage-note">${note}</p>`;
}

const PAGES = { parts: { label: 'UPGRADES', html: partsPage }, looks: { label: 'DRESS UP', html: stylePages } };

function page(progress, open) {
  const tabs = Object.entries(PAGES).map(([id, { label }]) => `<button type="button" class="garage-tab" data-page="${id}" aria-pressed="${id === open}">${label}</button>`);
  return `<div class="cart-tabs">${RACERS.map((shopper) => cartTab(shopper, progress)).join('')}</div>
    <div class="cart-head">${cartName(progress)}${stampRow(progress)}</div>
    <div class="garage-tabs">${tabs.join('')}</div>
    <div class="garage-page" data-open="${open}">${PAGES[open].html(progress)}</div>`;
}

export const myCartCard = {
  title: 'MY CART',
  className: 'garage',

  html: ({ progress }) => page(progress, 'parts'),

  // onCartChange(what) tells the store to put the change on the cart: 'cart', 'part' or 'look'.
  wire(card, { shopperProgress, onCartChange, onTurnCart }) {
    let open = 'parts';

    // The card is printed afresh; the keyboard stays on the button that was pressed, or on the open tab.
    function reprint(selector) {
      card.innerHTML = page(shopperProgress.load(), open);
      const pressed = card.querySelector(`${selector}:not(:disabled)`) ?? card.querySelector('.garage-tab[aria-pressed="true"]');
      pressed.focus({ preventScroll: true });
      return card.querySelector(selector);
    }

    const answers = {
      cart(id) {
        if (id === shopperProgress.load().chosenCart) return;
        shopperProgress.chooseCart(id);
        pop(reprint(`[data-cart="${id}"]`), 1.12);
        onCartChange('cart');
      },
      page(id) {
        open = id;
        reprint(`[data-page="${id}"]`);
      },
      slot(slot) {
        const bought = applyStampUpgrade(shopperProgress.load(), slot);
        if (!bought.ok) return;
        shopperProgress.save(bought.progress);
        const row = reprint(`[data-slot="${slot}"]`);
        play(row, [{ background: 'var(--gold)', scale: 1.06 }, { scale: 0.98, offset: 0.5 }, { scale: 1 }], 520);
        pop(row.querySelectorAll('.part-pips i')[bought.newLevel - 1], 2.6, 520);
        shake(card.querySelector('.cart-stamps'));
        onCartChange('part');
      },
      look(choice) {
        const [kind, id] = choice.split(':');
        const { prizesPutAway } = shopperProgress.load();
        shopperProgress.save({ style: { [kind]: id }, ...(kind === 'paint' && { prizesPutAway: { ...prizesPutAway, chromePaint: true } }) });
        pop(reprint(`[data-look="${choice}"]`), 1.1);
        onCartChange('look');
      },
      prize(id) {
        shopperProgress.save({ prizesPutAway: { ...shopperProgress.load().prizesPutAway, [id]: false } });
        pop(reprint(`[data-prize="${id}"]`), 1.1);
        onCartChange('look');
      },
    };

    card.addEventListener('click', ({ target }) => {
      const button = target.closest('button');
      const [kind, value] = Object.entries(button?.dataset ?? {})[0] ?? [];
      answers[kind]?.(value);
    });

    // Beside the card the cart can be turned by hand
    const floor = card.closest('.counter');
    floor.addEventListener('pointerdown', (event) => {
      if (event.target === floor) floor.setPointerCapture(event.pointerId);
    });
    floor.addEventListener('pointermove', (event) => {
      if (floor.hasPointerCapture(event.pointerId)) onTurnCart(event.movementX * TURN_PER_PIXEL);
    });
  },
};
