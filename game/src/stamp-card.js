// Loyalty Stamp Card progression: 6 stamps per row unlocks a cart or shopper gear upgrade.
// Never awards duplicate stamps for the same race receipt; excess stamps roll into the next row.

export const STAMPS_PER_ROW = 6;
export const MAX_UPGRADE_LEVEL = 3;

export function createDefaultUpgrades() {
  return {
    wheels: 0,
    basket: 0,
    sneakers: 0,
    gloves: 0,
  };
}

export function sanitizeUpgrades(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const clamp = (v) => Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(Number(v) || 0)));
  return {
    wheels: clamp(src.wheels),
    basket: clamp(src.basket),
    sneakers: clamp(src.sneakers),
    gloves: clamp(src.gloves),
  };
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
