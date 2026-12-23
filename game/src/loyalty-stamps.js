// Loyalty stamp card on the receipt: six stamps buy one cart or gear upgrade, in MY CART. New ones are thumped on
// one by one.

import { play, shake } from './card-motion.js';
import { isFullyUpgraded, upgradesReady } from './cart-level.js';
import { loyaltyStamp } from './printed-stamps.js';
import { STAMPS_PER_ROW, getStampCardView } from './stamp-card.js';

const THUMP_MS = 170;
const BETWEEN_THUMPS_MS = 330;

// Returns the card, thump(), to be called when it comes out of the till, and show(progress) for when stamps have been
// spent since. onThump is the sound of one stamp.
export function createLoyaltyStamps({ stampsEarned, totalStamps, spentStamps, upgrades }, { onMyCart, onThump }) {
  const card = document.createElement('div');

  function stampRow(filled, fresh) {
    return Array.from({ length: STAMPS_PER_ROW }, (_, i) => loyaltyStamp(i, i < filled, i < filled && i >= filled - fresh ? 'is-new' : '')).join('');
  }

  function render(progress, fresh) {
    const view = getStampCardView(progress);
    const ready = upgradesReady(progress);
    const missing = STAMPS_PER_ROW - view.currentRowFilled;
    const earned = fresh === 1 ? '+1 STAMP' : `+${fresh} STAMPS`;
    const hint = isFullyUpgraded(progress) ? 'EVERY PART AT TOP LEVEL' : `${missing} MORE FOR AN UPGRADE`;
    card.className = `loyalty-card${ready ? ' is-full' : ''}`;
    card.innerHTML = `
      <div class="loyalty-head"><span>${fresh ? earned : 'STAMP CARD'}</span>${ready ? '' : `<span>${hint}</span>`}</div>
      <div class="loyalty-stamps">${stampRow(view.currentRowFilled, Math.min(fresh, view.currentRowFilled))}</div>
      ${ready ? '<button type="button" class="print-btn print-btn--mustard upgrade-in-cart">UPGRADE IN MY CART</button>' : ''}`;
  }

  function thump() {
    [...card.querySelectorAll('.is-new')].forEach((stamp, i) => {
      const delay = i * BETWEEN_THUMPS_MS;
      const landing = play(stamp, [{ scale: 2.3, translate: '0 -2rem', opacity: 0 }, { opacity: 1, offset: 0.5 }, { scale: 1, translate: 0, opacity: 1 }], THUMP_MS, 'ease-in', delay);
      play(stamp.querySelector('.stamp-postmark'), [{ scale: 1.6, opacity: 0 }, { scale: 1.6, opacity: 0, offset: 0.4 }, { scale: 1 }], 220, 'ease-in', delay + THUMP_MS);
      landing?.finished.then(() => {
        if (card.offsetParent === null) return; // the receipt has been left
        shake(card, 160);
        onThump();
      });
    });
  }

  card.addEventListener('click', (event) => {
    if (event.target.closest('.upgrade-in-cart')) onMyCart();
  });

  render({ totalStamps, spentStamps, upgrades }, stampsEarned);
  return { card, thump, show: (progress) => render(progress, 0) };
}
