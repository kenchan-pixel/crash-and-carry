// What a rival makes of the carts around them: tuck in behind one, swing out, pop the bottle on a straight or
// charge the cart in front. Also the mild rule that keeps the field within sight of the player.

import { isBoostTime } from './cart-driver.js';
import { cartInLine, endPlayerPeace } from './rival-throws.js';

const PACE = Object.freeze({ from: 15, full: 70, easesOff: 0.06, pushesOn: 0.04 });
const CHARGE = Object.freeze({ nearest: 5, farthest: 13, sec: 1.4, restSec: 7 });
const SWING_OUT = 2.6; // metres to the side of the cart in front once the pull is there

// How well a rival drives, 0 to 1: the slowest rarely think of the bottle or a drift, the best ones always do.
export const craftOf = ({ skill }) => Math.max(0, Math.min(1, (skill - 0.93) / 0.07));

// 1 is a rival's own pace; at most 6% less far ahead of the player and 4% more far behind.
export function paceFor(racer, { player, racers }) {
  if (!racers.includes(player)) return 1;
  const lead = racer.totalProgress - player.totalProgress;
  const share = Math.max(0, Math.min(1, (Math.abs(lead) - PACE.from) / (PACE.full - PACE.from)));
  return lead > 0 ? 1 - PACE.easesOff * share : 1 + PACE.pushesOn * share;
}

function startCharge(racer, state) {
  const victim = cartInLine(racer, state, 1, CHARGE.nearest, CHARGE.farthest, 0.97);
  if (!victim || victim.ramRest > 0 || victim.invulnTimer > 0) return;
  racer.charge = { victim, left: CHARGE.sec };
  racer.chargeRest = CHARGE.restSec;
  if (victim.isPlayer) endPlayerPeace(state);
}

// Returns { boostTap, side }: side is where across the aisle to aim because of another cart, or null.
export function readTheField(racer, state, circuit, dt) {
  racer.chargeRest = Math.max(0, (racer.chargeRest ?? 2) - dt);
  let boostTap = false;
  if (racer.fizz >= 1 && isBoostTime(racer, circuit) && state.rng.next() < 0.002 + 0.02 * craftOf(racer.spec)) {
    boostTap = true;
    if (racer.chargeRest === 0 && state.rng.next() < racer.spec.throwAggro) startCharge(racer, state);
  }
  if (racer.charge) {
    racer.charge.left -= dt;
    const { victim, left } = racer.charge;
    if (left > 0 && victim.ramRest === 0 && !victim.finished) return { boostTap, side: victim.lateralOffset };
    racer.charge = null;
  }
  const front = racer.speed > 14 ? cartInLine(racer, state, 1, 2, 14, 0.96) : null;
  if (!front) return { boostTap, side: null };
  const out = front.lateralOffset > 0 ? -1 : 1;
  return { boostTap, side: racer.slipstream === 1 ? front.lateralOffset + out * SWING_OUT : front.lateralOffset };
}
