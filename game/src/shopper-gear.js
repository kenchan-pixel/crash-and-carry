// Shopper personal gear upgrades (Sneakers, Gloves): affect only push-start strides & vault window.

import { PUSH_TUNING } from './push-start.js';

export const SHOPPER_GEAR_SPECS = Object.freeze({
  sneakers: Object.freeze({
    id: 'sneakers',
    label: 'HIGH-TOP KICKS',
    maxLevel: 3,
    benefit: 'PUSH 2.6 → 2.8 M/S',
    tradeoff: 'FASTER 0.32S BEAT',
  }),
  gloves: Object.freeze({
    id: 'gloves',
    label: 'GRIP GLOVES',
    maxLevel: 3,
    benefit: 'HOP WINDOW 0.16S',
    tradeoff: '-0.1S HOP BOOST',
  }),
});

export function computeShopperGearMods(upgrades = {}) {
  const sneakersLv = Math.max(0, Math.min(3, Math.floor(Number(upgrades.sneakers) || 0)));
  const glovesLv = Math.max(0, Math.min(3, Math.floor(Number(upgrades.gloves) || 0)));

  return {
    sneakersLevel: sneakersLv,
    glovesLevel: glovesLv,
    pushImpulse: PUSH_TUNING.goodImpulse + (sneakersLv / 3) * 0.2,           // 2.6 -> 2.8 m/s
    stepIntervalSec: PUSH_TUNING.baseStepIntervalSec - (sneakersLv / 3) * 0.03, // 0.35 -> 0.32s
    hopWindowSec: PUSH_TUNING.hopWindowSec + (glovesLv / 3) * 0.04,          // 0.12 -> 0.16s
    hopBoostDurationSec: PUSH_TUNING.hopBoostDurationSec - (glovesLv / 3) * 0.1, // 0.5 -> 0.4s
  };
}
