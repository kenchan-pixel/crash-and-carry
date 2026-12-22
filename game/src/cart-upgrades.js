// Cart hardware upgrades (Wheels, Basket): zero top-speed buffs, balanced trade-offs.

import { CART } from './tuning.js';

export const CART_UPGRADE_SPECS = Object.freeze({
  wheels: Object.freeze({
    id: 'wheels',
    label: 'WIDE WHEELS',
    maxLevel: 3,
    benefit: '+0.25% CORNER GRIP',
    tradeoff: '+0.15S SPIN TIME',
  }),
  basket: Object.freeze({
    id: 'basket',
    label: 'TALL BASKET',
    maxLevel: 3,
    benefit: 'CAP 20 → 23 LOAD',
    tradeoff: '-0.1% STRAIGHT',
  }),
});

export function computeCartUpgradeMods(upgrades = {}) {
  const wheelsLv = Math.max(0, Math.min(3, Math.floor(Number(upgrades.wheels) || 0)));
  const basketLv = Math.max(0, Math.min(3, Math.floor(Number(upgrades.basket) || 0)));

  return {
    wheelsLevel: wheelsLv,
    basketLevel: basketLv,
    // Strictly never increases top straight speed (basket slightly trims straight by -0.1% at Lv 3)
    straightSpeedMult: 1 - (basketLv / 3) * 0.001,
    cornerTurnMult: 1 + (wheelsLv / 3) * 0.025,
    extraSpinSec: (wheelsLv / 3) * 0.15,
    basketCapacity: CART.loadCap + basketLv, // 20 -> 21 -> 22 -> 23
  };
}
