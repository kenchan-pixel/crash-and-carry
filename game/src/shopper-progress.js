// What a shopper carries from race to race: records, stamps, upgrades, the running Cup and the album.

import { cleanPutAway } from './album-prizes.js';
import { sanitizeCupState } from './cup-progress.js';
import { sanitizeAlbum } from './goods-album.js';
import { createSaveSlot } from './save-slot.js';
import { sanitizeUpgrades } from './stamp-card.js';

export const PROGRESS_KEY = 'crash_and_carry_progress_v1';

const wholeNumber = (value) => Math.max(0, Math.round(Number(value) || 0));

export function cleanProgress(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  return {
    bestTotalDue: wholeNumber(saved.bestTotalDue),
    racesCompleted: wholeNumber(saved.racesCompleted),
    wins: wholeNumber(saved.wins),
    totalStamps: wholeNumber(saved.totalStamps),
    spentStamps: wholeNumber(saved.spentStamps),
    upgrades: sanitizeUpgrades(saved.upgrades),
    cup: sanitizeCupState(saved.cup),
    album: sanitizeAlbum(saved.album),
    prizesPutAway: cleanPutAway(saved.prizesPutAway),
  };
}

export function createShopperProgress(openStorage) {
  const slot = createSaveSlot(PROGRESS_KEY, cleanProgress, openStorage);

  function save(changes) {
    const before = slot.load();
    return slot.store({
      ...before,
      ...changes,
      upgrades: { ...before.upgrades, ...changes.upgrades },
      bestTotalDue: Math.max(before.bestTotalDue, wholeNumber(changes.bestTotalDue)),
    });
  }

  return { load: slot.load, save, isKeptAfterVisit: slot.isKeptAfterVisit };
}
