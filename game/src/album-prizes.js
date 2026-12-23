// Prizes for filling the Goods Album. A won prize is used at once; the shopper can put it away again.

import { getAlbumSummary } from './goods-album.js';

export const ALBUM_PRIZES = Object.freeze([
  Object.freeze({ id: 'chromePaint', at: 8, label: 'CHROME PAINT', use: 'YOUR CART', onceWon: 'ALBUM PRIZE: ON YOUR CART NEXT RACE' }),
  Object.freeze({ id: 'airHorn', at: 16, label: 'AIR HORN', use: 'YOUR HORN', onceWon: 'ALBUM PRIZE: HONK IT NOW' }),
  Object.freeze({ id: 'goldReceipt', at: 24, label: 'GOLD RECEIPT', use: 'YOUR TILL ROLL', onceWon: 'ALBUM PRIZE: ON YOUR NEXT RECEIPT' }),
]);

export function cleanPutAway(raw) {
  return Object.fromEntries(ALBUM_PRIZES.map(({ id }) => [id, Boolean(raw?.[id])]));
}

export function listPrizes({ album, prizesPutAway }) {
  const { unlockedCount } = getAlbumSummary(album);
  return ALBUM_PRIZES.map((prize) => {
    const isWon = unlockedCount >= prize.at;
    return { ...prize, isWon, inUse: isWon && !prizesPutAway[prize.id] };
  });
}

// { chromePaint, airHorn, goldReceipt }: true for each prize that is won and not put away.
export function prizesInUse(progress) {
  return Object.fromEntries(listPrizes(progress).map(({ id, inUse }) => [id, inUse]));
}

export function togglePrize(progress, prizeId) {
  return { ...progress.prizesPutAway, [prizeId]: !progress.prizesPutAway[prizeId] };
}
