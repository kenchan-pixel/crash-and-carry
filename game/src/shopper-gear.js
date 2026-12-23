// What the shopper wears: high-top kicks that push harder and grip gloves that hold on to a boost.
// Lists read by level: [bare, level 1, level 2, level 3].

import { percent } from './cart-upgrades.js';
import { perkOf } from './shopper-perks.js';

const KICKS = { topSpeed: [0, 0.02, 0.04, 0.06], fasterRun: [0, 0.8, 1.6, 2.4] };
const GLOVES = { longerSoda: [0, 0.2, 0.4, 0.6], widerTapSec: [0, 0.03, 0.06, 0.09] };

export const SHOPPER_GEAR_SPECS = Object.freeze({
  sneakers: Object.freeze({
    label: 'KICKS',
    gives: (level) => `TOP SPEED +${percent(KICKS.topSpeed[level])}, FASTER START`,
  }),
  gloves: Object.freeze({
    label: 'GLOVES',
    gives: (level) => `SODA BOOSTS LAST ${percent(GLOVES.longerSoda[level])} LONGER`,
  }),
});

export function computeShopperGearMods({ sneakers = 0, gloves = 0 } = {}, shopperId = null) {
  const perk = perkOf(shopperId);
  return {
    topSpeedMult: 1 + KICKS.topSpeed[sneakers] + (perk.topSpeed ?? 0),
    fasterRun: KICKS.fasterRun[sneakers],
    sodaMult: 1 + GLOVES.longerSoda[gloves] + (perk.longerSoda ?? 0),
    widerTapSec: GLOVES.widerTapSec[gloves],
    launchShare: 1 + (perk.launch ?? 0),
    startFizz: perk.startFizz ?? 0,
  };
}
