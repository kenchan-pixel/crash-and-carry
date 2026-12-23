// A road that changes in the race: a cart with a load of 14 or more, at speed, goes straight through an EXPRESS
// gate, the ramp and the stock behind it. The crash slows that cart down; the short cut is open to everybody for the
// rest of the race. Light carts would rather keep it shut: they were the only ones who could fly over it.

import { SMASH } from './physics-tuning.js';

// Lane -> who went through it and when. A new race starts with every gate standing.
export const createSmashes = () => new Map();
export const isSmashed = (smashes, lane) => Boolean(smashes?.has(lane));

// Only from the front: the gate is built against the traffic of its own lane.
export function canSmash(racer, { gatePos }, load) {
  const isFacingIt = Math.cos(racer.heading - gatePos.heading) > 0.5;
  return load >= SMASH.minLoad && racer.speed >= SMASH.minSpeed && isFacingIt && !(racer.spinTimer > 0);
}

export function smashGate(smashes, racer, lane) {
  smashes.set(lane, { byId: racer.id, atSec: 0, speed: racer.speed });
  racer.speed *= SMASH.speedKept;
}

// The shoppers who fill their carts to the brim open it themselves once the first lap is over.
export function wouldSmash(racer, load) {
  return racer.spec.linePref === 'value' && racer.lap >= SMASH.rivalsFromLap && load >= SMASH.minLoad && racer.speed >= SMASH.minSpeed + 2;
}
