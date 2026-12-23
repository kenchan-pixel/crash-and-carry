// Everything the rules remember about one shopper and their cart during a race.

import { createDriverHands } from './cart-driver.js';
import { createBasket } from './cart-load.js';
import { computeCartUpgradeMods } from './cart-upgrades.js';
import { createDriftState } from './drift-boost.js';
import { createPushState } from './push-start.js';
import { computeShopperGearMods } from './shopper-gear.js';
import { FIZZ, MULTIPLIER } from './tuning.js';

export function createRacerState(spec, slot, gridIndex, upgrades) {
  const cartMods = computeCartUpgradeMods(upgrades, spec.id);
  const gearMods = computeShopperGearMods(upgrades, spec.id);
  const aiPushJitter =
    spec.id === 'dash' ? 0.04 : spec.id === 'nan' ? 0.14 : spec.craft >= 0.6 ? 0.07 : 0.10;
  return {
    id: spec.id,
    name: spec.name,
    number: spec.number,
    isPlayer: spec.isPlayer,
    spec,
    gridIndex,
    x: slot.x,
    z: slot.z,
    heading: slot.heading,
    speed: 0,
    trackS: slot.s,
    lateralOffset: slot.lateral,
    totalProgress: -(6.5 + Math.floor(gridIndex / 2) * 4.1),
    lap: 1,
    sector: 0,
    passedHalfway: false,
    liveRank: gridIndex + 1,
    basket: createBasket(cartMods.basketCapacity),
    drift: createDriftState(),
    push: createPushState(),
    upgrades,
    cartMods,
    gearMods,
    aiPushJitter,
    fizz: FIZZ.atStart + gearMods.startFizz, // 0..3 in the soda bottle
    slipstream: 0, // 0..1, how hard the cart in front pulls this one along
    feltSlipstream: false,
    onPad: null,
    ramRest: 0,
    wobbleTimer: 0,
    shoveX: 0,
    shoveZ: 0,
    pace: 1, // rivals ease off or push on a little, see rival-shoppers.js
    throwsBack: false,
    shieldActive: false,
    spinTimer: 0,
    spinVisualAngle: 0,
    invulnTimer: 0,
    slowTimer: 0,
    vacuumTimer: 0,
    slowFactor: 1.0,
    stuckTimer: 0,
    pickupBounce: 0,
    fullAlertCooldown: 0,
    aiThrowCooldown: 2.5 + gridIndex * 0.4,
    hands: createDriverHands(),
    finished: false,
    finishTime: null,
    finishOrder: null,
    finishMultiplier: MULTIPLIER.firstAcross,
    finalGoodsValue: 0,
    finalTotalDue: 0,
    timesSpun: 0,

    itemsPickedCount: 0,
    itemsUsedCount: 0,
    itemUseByGood: {},
    unstickCount: 0,
    touchingWall: false,
    timedOut: false, // still in the aisles when the checkout gate closed
    expressStage: 0,
    laneTaken: null, // the EXPRESS lane this cart is through the gate of
    isFlying: false,
    height: 0, // metres above the floor, on a ramp or in the air
    noseUp: 0,
    stuntAt: null,
  };
}
