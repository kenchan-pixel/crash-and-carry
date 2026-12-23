// Goods Album: eight goods, three stamps each, and the prizes for filling pages.

import { listPrizes, togglePrize } from './album-prizes.js';
import { getAlbumSummary } from './goods-album.js';
import { goodsPicture } from './goods-pictures.js';
import { dollars } from './price-lettering.js';
import { ALBUM_FIELDS, printedStamp } from './printed-stamps.js';

// Three stamps to a good: for picking it up, for a golden one and for using it.
function albumEntry({ id, label, price, weight, normal, golden, hit }) {
  const stamp = (kind, isStuck) => printedStamp({
    picture: goodsPicture(id), field: ALBUM_FIELDS[kind], label: kind.toUpperCase(), isStuck, isPostmarked: kind === 'used', className: `stamp--${kind}`,
  });
  return `<div class="album-entry">
      <b>${label}</b><small>${dollars(price)} · LOAD ${weight}</small>
      <div class="album-stamps">${stamp('got', normal)}${stamp('gold', golden)}${stamp('used', hit)}</div>
    </div>`;
}

function prizeCoupon({ id, at, label, use, isWon, inUse }) {
  const state = isWon ? `${use}: ${inUse ? 'ON' : 'OFF'}` : `AT ${at} STAMPS`;
  return `<button type="button" class="album-prize${isWon ? ' is-won' : ''}" data-prize="${id}" aria-pressed="${inUse}"${isWon ? '' : ' disabled'}><b>${label}</b><span>${state}</span></button>`;
}

export const goodsAlbumCard = {
  title: 'GOODS ALBUM',
  wide: true,

  html({ progress }) {
    const { entries, unlockedCount, totalCount } = getAlbumSummary(progress.album);
    return `
      <div class="album-prizes"><strong>${unlockedCount} OF ${totalCount}<br>STAMPS</strong><div data-part="prizes">${listPrizes(progress).map(prizeCoupon).join('')}</div></div>
      <div class="album-grid">${entries.map(albumEntry).join('')}</div>`;
  },

  // onPrizeChange(prizeId) lets the store show, or sound, the choice at once.
  wire(card, { shopperProgress, onPrizeChange }) {
    const coupons = card.querySelector('[data-part="prizes"]');
    coupons.addEventListener('click', ({ target }) => {
      const prizeId = target.closest('[data-prize]')?.dataset.prize;
      if (!prizeId) return;
      const progress = shopperProgress.save({ prizesPutAway: togglePrize(shopperProgress.load(), prizeId) });
      coupons.innerHTML = listPrizes(progress).map(prizeCoupon).join('');
      coupons.querySelector(`[data-prize="${prizeId}"]`).focus();
      onPrizeChange(prizeId);
    });
  },
};
