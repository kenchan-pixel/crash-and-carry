// Basket inventory & physical load penalties (0..20 load cap, stack-order LIFO throw/drop).

import { CART, SPIN_AND_DROP } from './physics-tuning.js';
import { GOODS_CATALOG, GOLDEN_GOOD_MULTIPLIER } from './goods-catalog.js';

export function getGoodSpec(goodId) {
  const spec = GOODS_CATALOG[goodId];
  if (!spec) throw new Error(`Unknown goodId: ${goodId}`);
  return spec;
}

export function getGoodPrice(item) {
  const base = getGoodSpec(item.goodId).price;
  return item.golden ? base * GOLDEN_GOOD_MULTIPLIER : base;
}

export function getGoodWeight(item) {
  return getGoodSpec(item.goodId).weight;
}

export function createBasket(capacity = CART.loadCap) {
  return {
    capacity,
    items: [], // bottom -> top stack
  };
}

export function getBasketLoad(basket) {
  let sum = 0;
  for (const item of basket.items) sum += getGoodWeight(item);
  return sum;
}

export function getBasketValue(basket) {
  let sum = 0;
  for (const item of basket.items) sum += getGoodPrice(item);
  return sum;
}

export function canFitItem(basket, item) {
  return getBasketLoad(basket) + getGoodWeight(item) <= basket.capacity;
}

export function pushBasketItem(basket, item) {
  if (!canFitItem(basket, item)) return false;
  basket.items.push({
    uid: item.uid,
    goodId: item.goodId,
    golden: Boolean(item.golden),
  });
  return true;
}

export function peekTopItem(basket) {
  return basket.items.length > 0 ? basket.items[basket.items.length - 1] : null;
}

export function popTopItem(basket) {
  return basket.items.length > 0 ? basket.items.pop() : null;
}

// The good on top goes to the bottom, so the next one is ready to throw.
export function moveTopToBottom(basket) {
  if (basket.items.length < 2) return false;
  basket.items.unshift(basket.items.pop());
  return true;
}

// How far a cart reaches for goods: arm's length, or half the aisle while its vacuum is running.
export function getPickupReach(racer) {
  return racer.vacuumTimer > 0 ? SPIN_AND_DROP.vacuumRadius : racer.cartMods.pickupReach;
}

export function popItemsUpToLoad(basket, targetLoad) {
  const dropped = [];
  let droppedLoad = 0;
  while (basket.items.length > 0 && droppedLoad < targetLoad) {
    const item = basket.items.pop();
    dropped.push(item);
    droppedLoad += getGoodWeight(item);
  }
  return dropped;
}

export function computeLoadPerformance(load) {
  const topSpeed = CART.baseTopSpeed * (1 - load * CART.speedPenaltyPerLoad);
  const zeroToTopSec = CART.emptyZeroToTopSec + load * CART.accelPenaltyPerLoadSec;
  const accelRate = topSpeed / zeroToTopSec;
  const grip = 1 - load * CART.turnPenaltyPerLoad;
  return {
    load,
    topSpeed,
    zeroToTopSec,
    accelRate,
    grip,
  };
}

// rad/s at full lock: a cart bites at walking pace and sweeps a wide arc at top speed.
export function computeTurnRate(speed, grip) {
  const share = Math.max(0, (Math.abs(speed) - CART.fullBiteSpeed) / (CART.baseTopSpeed - CART.fullBiteSpeed));
  return Math.max(CART.leastTurnRate, CART.slowTurnRate + (CART.fastTurnRate - CART.slowTurnRate) * share) * grip;
}
