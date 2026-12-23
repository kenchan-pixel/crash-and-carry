// Loyalty Stamp Card progression: 6 stamps per row unlocks a cart or shopper gear upgrade.
// Never awards duplicate stamps for the same race receipt; excess stamps roll into the next row.

import { CART_UPGRADE_SPECS } from './cart-upgrades.js';
import { savedNumber } from './save-slot.js';
import { SHOPPER_GEAR_SPECS } from './shopper-gear.js';

export const STAMPS_PER_ROW = 6;
export const MAX_UPGRADE_LEVEL = 3;

// Every part and piece of gear a shopper can own, in the order the receipt offers them.
export const UPGRADE_SPECS = Object.freeze({ ...CART_UPGRADE_SPECS, ...SHOPPER_GEAR_SPECS });

// Levels for all slots, each clamped to 0..3 whatever a save slot or caller hands in.
export function sanitizeUpgrades(raw) {
  const clamp = (v) => Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(savedNumber(v) || 0)));
  return Object.fromEntries(Object.keys(UPGRADE_SPECS).map((slot) => [slot, clamp(raw?.[slot])]));
}

// Rivals shop too, one level for every two of the player.
export function rivalUpgradesFor(playerUpgrades) {
  const levels = Object.entries(sanitizeUpgrades(playerUpgrades));
  return Object.fromEntries(levels.map(([slot, level]) => [slot, Math.floor(level / 2)]));
}

export function computeAvailableUpgrades(totalStamps, spentStamps = 0) {
  const unspent = Math.max(0, Math.floor(Number(totalStamps) || 0) - Math.floor(Number(spentStamps) || 0));
  return Math.floor(unspent / STAMPS_PER_ROW);
}

export function applyStampUpgrade(progress, slotKey) {
  const upgrades = sanitizeUpgrades(progress.upgrades);
  if (!(slotKey in upgrades)) return { ok: false, reason: 'unknown-slot', progress };
  if (upgrades[slotKey] >= MAX_UPGRADE_LEVEL) return { ok: false, reason: 'max-level', progress };

  const totalStamps = Math.max(0, Math.floor(Number(progress.totalStamps) || 0));
  const spentStamps = Math.max(0, Math.floor(Number(progress.spentStamps) || 0));
  if (totalStamps - spentStamps < STAMPS_PER_ROW) {
    return { ok: false, reason: 'insufficient-stamps', progress };
  }

  upgrades[slotKey] += 1;
  return {
    ok: true,
    slotKey,
    newLevel: upgrades[slotKey],
    progress: {
      ...progress,
      spentStamps: spentStamps + STAMPS_PER_ROW,
      upgrades,
    },
  };
}

export function getStampCardView(progress) {
  const totalStamps = Math.max(0, Math.floor(Number(progress.totalStamps) || 0));
  const spentStamps = Math.max(0, Math.floor(Number(progress.spentStamps) || 0));
  const unspent = Math.max(0, totalStamps - spentStamps);
  const readyCount = Math.floor(unspent / STAMPS_PER_ROW);
  const currentRowFilled = readyCount > 0 ? STAMPS_PER_ROW : unspent % STAMPS_PER_ROW;
  return {
    totalStamps,
    spentStamps,
    unspent,
    readyCount,
    currentRowFilled,
    upgrades: sanitizeUpgrades(progress.upgrades),
  };
}
