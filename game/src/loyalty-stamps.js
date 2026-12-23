// Loyalty stamp card on the receipt: six stamps buy one cart or gear upgrade. New ones are thumped on one by one.

import { play, shake } from './card-motion.js';
import { loyaltyStamp } from './printed-stamps.js';
import { MAX_UPGRADE_LEVEL, STAMPS_PER_ROW, UPGRADE_SPECS, getStampCardView } from './stamp-card.js';

const THUMP_MS = 170;
const BETWEEN_THUMPS_MS = 330;

// One button per slot: the level on offer, what it gives and, in the last line, what it costs.
function upgradeButton(slot, ownedLevel) {
  const { label, gives, costs } = UPGRADE_SPECS[slot];
  if (ownedLevel >= MAX_UPGRADE_LEVEL) {
    return `<button type="button" class="upgrade-btn" data-slot="${slot}" disabled>${label} MAX<small>${gives(ownedLevel)}</small><small>${costs(ownedLevel)}</small></button>`;
  }
  const next = ownedLevel + 1;
  return `<button type="button" class="upgrade-btn" data-slot="${slot}">${label} ${next}<small>${gives(next)}</small><small>${costs(next)}</small></button>`;
}

// Returns the card and thump(), to be called when it comes out of the till. onThump is the sound of one stamp.
export function createLoyaltyStamps({ stampsEarned, totalStamps, spentStamps, upgrades }, { onRedeem, onThump }) {
  const card = document.createElement('div');

  function stampRow(filled, fresh) {
    return Array.from({ length: STAMPS_PER_ROW }, (_, i) => loyaltyStamp(i, i < filled, i < filled && i >= filled - fresh ? 'is-new' : '')).join('');
  }

  function render(progress, fresh, note) {
    const view = getStampCardView(progress);
    const canUpgrade = view.readyCount > 0 && Object.values(view.upgrades).some((level) => level < MAX_UPGRADE_LEVEL);
    const missing = STAMPS_PER_ROW - view.currentRowFilled;
    const picks = Object.entries(view.upgrades).map(([slot, level]) => upgradeButton(slot, level));
    const earned = fresh === 1 ? '+1 STAMP' : `+${fresh} STAMPS`;
    card.className = `loyalty-card${canUpgrade ? ' is-full' : ''}`;
    card.innerHTML = `
      <div class="loyalty-head"><span>${note || (fresh ? earned : 'STAMP CARD')}</span>${canUpgrade ? '' : `<span>${missing} MORE FOR AN UPGRADE</span>`}</div>
      <div class="loyalty-stamps">${stampRow(view.currentRowFilled, Math.min(fresh, view.currentRowFilled))}</div>
      ${canUpgrade ? `<span class="upgrade-ribbon">PICK AN UPGRADE</span><div class="upgrade-row">${picks.join('')}</div>` : ''}`;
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
    const pick = event.target.closest('[data-slot]');
    const progress = pick && onRedeem(pick.dataset.slot);
    if (!progress) return;
    const { slot } = pick.dataset;
    render(progress, 0, `${UPGRADE_SPECS[slot].label} NOW LEVEL ${progress.upgrades[slot]}!`);
    card.dispatchEvent(new CustomEvent('upgraded', { bubbles: true }));
  });

  render({ totalStamps, spentStamps, upgrades }, stampsEarned, '');
  return { card, thump };
}
