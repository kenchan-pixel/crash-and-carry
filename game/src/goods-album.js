// Goods Album (Almanac) progress tracking for all 7 supermarket goods × 3 card variants (21 cards).

import { GOODS_CATALOG } from './tuning.js';

export const ALBUM_GOOD_IDS = Object.freeze([
  'tv',
  'watermelon',
  'soda',
  'oil',
  'tp',
  'turkey',
  'flour',
]);

export const ALBUM_VARIANTS = Object.freeze(['normal', 'golden', 'hit']);

const ALBUM_MILESTONES = Object.freeze([
  Object.freeze({ at: 7, label: 'CHROME PAINT' }),
  Object.freeze({ at: 14, label: 'AIR HORN' }),
  Object.freeze({ at: 21, label: 'GOLD RECEIPT' }),
]);

export function createEmptyAlbum() {
  const album = {};
  for (const id of ALBUM_GOOD_IDS) {
    album[id] = { normal: false, golden: false, hit: false };
  }
  return album;
}

export function sanitizeAlbum(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const album = {};
  for (const id of ALBUM_GOOD_IDS) {
    const entry = src[id] && typeof src[id] === 'object' ? src[id] : {};
    album[id] = {
      normal: Boolean(entry.normal),
      golden: Boolean(entry.golden),
      hit: Boolean(entry.hit),
    };
  }
  return album;
}

export function recordAlbumEvent(album, goodId, variant) {
  const next = sanitizeAlbum(album);
  if (!ALBUM_GOOD_IDS.includes(goodId) || !ALBUM_VARIANTS.includes(variant)) {
    return { album: next, newlyUnlocked: false };
  }
  if (next[goodId][variant]) {
    return { album: next, newlyUnlocked: false };
  }
  next[goodId][variant] = true;
  return { album: next, newlyUnlocked: true };
}

export function getAlbumSummary(album) {
  const clean = sanitizeAlbum(album);
  let unlockedCount = 0;
  const entries = [];

  for (const id of ALBUM_GOOD_IDS) {
    const spec = GOODS_CATALOG[id] || { label: id.toUpperCase(), price: 0, weight: 1 };
    const state = clean[id];
    if (state.normal) unlockedCount += 1;
    if (state.golden) unlockedCount += 1;
    if (state.hit) unlockedCount += 1;
    entries.push({
      id,
      label: spec.label,
      price: spec.price,
      weight: spec.weight,
      normal: state.normal,
      golden: state.golden,
      hit: state.hit,
    });
  }

  const milestones = ALBUM_MILESTONES.map((m) => ({
    at: m.at,
    label: m.label,
    unlocked: unlockedCount >= m.at,
  }));

  return {
    unlockedCount,
    totalCount: ALBUM_GOOD_IDS.length * ALBUM_VARIANTS.length,
    entries,
    milestones,
  };
}
