// Cart parts bought with loyalty stamps: wheels, basket, handlebar and bumper, three levels each.
// Every part gives a little and costs a little, and none of them ever adds top speed.
// Each list below reads by level: [no part, level 1, level 2, level 3].

import { CART, SPIN_AND_DROP } from './physics-tuning.js';

const WHEELS = { cornerGrip: [0, 0.02, 0.04, 0.06], extraSpinSec: [0, 0.02, 0.04, 0.05] };
const BASKET = { extraLoad: [0, 1, 2, 3] }; // of lighter wire: a full one is as heavy as a full basket without the part
const HANDLEBAR = { extraReach: [0, 0.05, 0.1, 0.15], throwDelaySec: [0, 0.03, 0.06, 0.1] };
const BUMPER = { softHits: [0, 1, 2, Infinity], straightLoss: [0, 0.0002, 0.0004, 0.0006] };

const percent = (share) => `${+(share * 100).toFixed(2)}%`;

export const CART_UPGRADE_SPECS = Object.freeze({
  wheels: Object.freeze({
    label: 'WHEELS',
    gives: (level) => `+${percent(WHEELS.cornerGrip[level])} CORNER GRIP`,
    costs: (level) => `SPINS +${WHEELS.extraSpinSec[level]}S`,
  }),
  basket: Object.freeze({
    label: 'BASKET',
    gives: (level) => `HOLDS ${CART.loadCap + BASKET.extraLoad[level]} LOAD`,
    costs: () => 'MORE TO LOSE',
  }),
  handlebar: Object.freeze({
    label: 'HANDLEBAR',
    gives: (level) => `+${percent(HANDLEBAR.extraReach[level])} REACH`,
    costs: (level) => `THROWS +${HANDLEBAR.throwDelaySec[level]}S`,
  }),
  bumper: Object.freeze({
    label: 'BUMPER',
    gives: (level) => `${['', '1ST HIT', '2 HITS', 'ALL HITS'][level]}: DROP 1 LESS`,
    costs: (level) => `-${percent(BUMPER.straightLoss[level])} SPEED`,
  }),
});

export function computeCartUpgradeMods({ wheels = 0, basket = 0, handlebar = 0, bumper = 0 } = {}) {
  return {
    straightSpeedMult: 1 - BUMPER.straightLoss[bumper],
    cornerTurnMult: 1 + WHEELS.cornerGrip[wheels],
    extraSpinSec: WHEELS.extraSpinSec[wheels],
    basketCapacity: CART.loadCap + BASKET.extraLoad[basket],
    weightShare: CART.loadCap / (CART.loadCap + BASKET.extraLoad[basket]),
    pickupReach: SPIN_AND_DROP.pickupRadius * (1 + HANDLEBAR.extraReach[handlebar]),
    throwDelaySec: HANDLEBAR.throwDelaySec[handlebar],
    softHits: BUMPER.softHits[bumper],
  };
}
