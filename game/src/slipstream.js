// Slipstream: a cart tucked in close behind another one is pulled along, harder the longer it stays there.

import { SLIPSTREAM } from './physics-tuning.js';

function isTuckedInBehind(racer, other) {
  if (other === racer || other.finished || other.speed < SLIPSTREAM.leastSpeed) return false;
  const dx = other.x - racer.x;
  const dz = other.z - racer.z;
  const sin = Math.sin(racer.heading);
  const cos = Math.cos(racer.heading);
  const ahead = dx * sin + dz * cos;
  if (ahead < SLIPSTREAM.nearest || ahead > SLIPSTREAM.farthest) return false;
  return Math.abs(dx * cos - dz * sin) <= SLIPSTREAM.sideways && Math.cos(other.heading - racer.heading) > 0.7;
}

// The cart this one is tucked in behind, if there is one.
export const cartInFront = (racer, racers) => racers.find((other) => isTuckedInBehind(racer, other));

// Returns an event each time the pull reaches its full strength.
export function stepSlipstream(racer, racers, dt) {
  const canPull = racer.speed > SLIPSTREAM.leastSpeed && !(racer.spinTimer > 0) && racer.push.mode === 'seated';
  const isPulled = canPull && Boolean(cartInFront(racer, racers));
  const before = racer.slipstream;
  racer.slipstream = Math.max(0, Math.min(1, before + (dt / SLIPSTREAM.buildSec) * (isPulled ? 1 : -1)));
  if (racer.slipstream === 0) racer.feltSlipstream = false;
  if (racer.slipstream < 1 || racer.feltSlipstream) return null;
  racer.feltSlipstream = true;
  return { type: 'slipstream', racerId: racer.id, isPlayer: racer.isPlayer, x: racer.x, z: racer.z };
}
