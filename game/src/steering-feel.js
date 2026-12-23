// The STEERING setting, 50% to 150%. It scales how fast the wheel goes over and, more gently, how far full lock
// goes, so a calmer wheel is still able to take every bend.

import { savedNumber } from './save-slot.js';

export const STEERING = Object.freeze({ min: 0.5, max: 1.5, step: 0.1, usual: 1 });

const SECONDS_TO_FULL_LOCK = 0.15;
const SECONDS_TO_CENTRE = 0.07;
const LOCK_AT_MIN = 0.65;
const LOCK_AT_MAX = 1.25;

export function cleanSteering(value) {
  const steering = savedNumber(value ?? STEERING.usual);
  if (!Number.isFinite(steering)) return STEERING.usual;
  return Math.max(STEERING.min, Math.min(STEERING.max, Math.round(steering * 10) / 10));
}

export function steeringFeel(steering) {
  const share = steering - STEERING.usual; // -0.5 .. 0.5
  const lock = 1 + share * 2 * (share < 0 ? 1 - LOCK_AT_MIN : LOCK_AT_MAX - 1);
  return { lock, secondsToLock: SECONDS_TO_FULL_LOCK / steering, secondsToCentre: SECONDS_TO_CENTRE };
}

// Keys are on or off; the wheel eases over, so a tap nudges the cart and a hold commits to the turn.
export function turnWheel(wheel, wanted, steering, dt) {
  const { lock, secondsToLock, secondsToCentre } = steeringFeel(steering);
  const isStraightening = wanted === 0 || wanted * wheel < 0;
  const step = (lock * dt) / (isStraightening ? secondsToCentre : secondsToLock);
  return wheel + Math.max(-step, Math.min(step, wanted * lock - wheel));
}
