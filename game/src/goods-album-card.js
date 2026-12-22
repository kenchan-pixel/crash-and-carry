// Goods Album: seven goods, three stamps each, and the prizes for filling pages.

import { getAlbumSummary } from './goods-album.js';
import { goodsPicture } from './goods-pictures.js';
import { dollars } from './price-lettering.js';

function albumStamp(label, collected, kind) {
  return `<span class="album-stamp album-stamp--${kind}${collected ? ' is-collected' : ''}">${label}</span>`;
}

function albumEntry({ id, label, price, weight, normal, golden, hit }) {
  return `<div class="album-entry">
      <div class="album-picture${normal || golden || hit ? '' : ' is-missing'}">${goodsPicture(id)}</div>
      <b>${label}</b><small>${dollars(price)} · LOAD ${weight}</small>
      <div class="album-stamps">${albumStamp('GOT', normal, 'got')}${albumStamp('GOLD', golden, 'gold')}${albumStamp('USED', hit, 'used')}</div>
    </div>`;
}

export const goodsAlbumCard = {
  title: 'GOODS ALBUM',
  wide: true,

  html({ album }) {
    const { entries, milestones, unlockedCount, totalCount } = getAlbumSummary(album);
    const prizes = milestones.map(({ at, label, unlocked }) => `<span class="album-prize${unlocked ? ' is-won' : ''}">${at} STAMPS: ${label}</span>`);
    return `
      <div class="album-prizes"><b>${unlockedCount} OF ${totalCount} STAMPS</b>${prizes.join('')}</div>
      <div class="album-grid">${entries.map(albumEntry).join('')}</div>`;
  },
};
