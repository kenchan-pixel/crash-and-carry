// Cart parts bought with loyalty stamps: wheels, basket, handlebar and bumper, three levels each. Every level is
// meant to be felt on the next lap. Each list below reads by level: [no part, level 1, level 2, level 3].

import { CART, SPIN_AND_DROP } from './physics-tuning.js';
import { perkOf } from './shopper-perks.js';

const WHEELS = { cornerGrip: [0, 0.06, 0.12, 0.18], driftCharge: [0, 0.12, 0.24, 0.36] };
const BASKET = { extraLoad: [0, 2, 4, 6] }; // of lighter wire: a full one is as heavy as a full basket without the part
const HANDLEBAR = { extraReach: [0, 0.25, 0.5, 0.75] };
const BUMPER = { shorterSpin: [0, 0.15, 0.3, 0.45], spillsLess: [0, 1, 2, SPIN_AND_DROP.dropTargetLoad] };

export const percent = (share) => `${Math.round(share * 100)}%`;

export const CART_UPGRADE_SPECS = Object.freeze({
  wheels: Object.freeze({
    label: 'WHEELS',
    gives: (level) => `GRIP +${percent(WHEELS.cornerGrip[level])}, DRIFT CHARGE +${percent(WHEELS.driftCharge[level])}`,
  }),
  basket: Object.freeze({
    label: 'BASKET',
    gives: (level) => `HOLDS ${CART.loadCap + BASKET.extraLoad[level]} LOAD, NOT ${CART.loadCap}`,
  }),
  handlebar: Object.freeze({
    label: 'HANDLEBAR',
    gives: (level) => `GRABS GOODS FROM ${percent(HANDLEBAR.extraReach[level])} FURTHER`,
  }),
  bumper: Object.freeze({
    label: 'BUMPER',
    gives: (level) => `SPINS ${percent(BUMPER.shorterSpin[level])} SHORTER, SPILLS ${level === 3 ? 'NOTHING' : 'LESS'}`,
  }),
});

export function computeCartUpgradeMods({ wheels = 0, basket = 0, handlebar = 0, bumper = 0 } = {}, shopperId = null) {
  const perk = perkOf(shopperId);
  const capacity = CART.loadCap + BASKET.extraLoad[basket] + (perk.extraLoad ?? 0);
  return {
    cornerTurnMult: 1 + WHEELS.cornerGrip[wheels],
    driftChargeMult: 1 + WHEELS.driftCharge[wheels] + (perk.driftCharge ?? 0),
    basketCapacity: capacity,
    weightShare: CART.loadCap / capacity,
    pickupReach: SPIN_AND_DROP.pickupRadius * (1 + HANDLEBAR.extraReach[handlebar] + (perk.extraReach ?? 0)),
    spinSec: SPIN_AND_DROP.spinDurationSec * (1 - BUMPER.shorterSpin[bumper] - (perk.shorterSpin ?? 0)),
    spillLoad: Math.max(0, SPIN_AND_DROP.dropTargetLoad - BUMPER.spillsLess[bumper]),
  };
}
