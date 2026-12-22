// Loyalty stamp card on the receipt: six stamps buy one cart or gear upgrade.

import { MAX_UPGRADE_LEVEL, STAMPS_PER_ROW, UPGRADE_SPECS, getStampCardView } from './stamp-card.js';

// One button per slot: the level on offer, what it gives and, in the last line, what it costs.
function upgradeButton(slot, ownedLevel) {
  const { label, gives, costs } = UPGRADE_SPECS[slot];
  if (ownedLevel >= MAX_UPGRADE_LEVEL) {
    return `<button type="button" class="upgrade-btn" data-slot="${slot}" disabled>${label} MAX<small>${gives(ownedLevel)}</small><small>${costs(ownedLevel)}</small></button>`;
  }
  const next = ownedLevel + 1;
  return `<button type="button" class="upgrade-btn" data-slot="${slot}">${label} ${next}<small>${gives(next)}</small><small>${costs(next)}</small></button>`;
}

export function createLoyaltyStamps({ stampsEarned, totalStamps, spentStamps, upgrades }, onRedeem) {
  const card = document.createElement('div');
  card.className = 'loyalty-card';

  function stampRow(filled, fresh) {
    return Array.from({ length: STAMPS_PER_ROW }, (_, i) => {
      const state = i >= filled ? '' : i >= filled - fresh ? 'is-stamped is-new' : 'is-stamped';
      return `<i class="${state}">${i < filled ? '★' : i + 1}</i>`;
    }).join('');
  }

  function render(progress, fresh, note) {
    const view = getStampCardView(progress);
    const canUpgrade = view.readyCount > 0 && Object.values(view.upgrades).some((level) => level < MAX_UPGRADE_LEVEL);
    const missing = STAMPS_PER_ROW - view.currentRowFilled;
    const hint = canUpgrade ? 'PICK AN UPGRADE:' : `${missing} MORE FOR AN UPGRADE`;
    const picks = Object.entries(view.upgrades).map(([slot, level]) => upgradeButton(slot, level));
    card.innerHTML = `
      <div class="loyalty-head"><span>${note || (fresh ? `+${fresh} STAMPS` : 'STAMP CARD')}</span><span>${hint}</span></div>
      <div class="loyalty-stamps">${stampRow(view.currentRowFilled, Math.min(fresh, view.currentRowFilled))}</div>
      ${canUpgrade ? `<div class="upgrade-row">${picks.join('')}</div>` : ''}`;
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
  return card;
}
