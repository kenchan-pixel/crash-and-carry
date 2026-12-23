// The seven rivals: what each one drives for and how keenly they drift. They sit in the same carts as the player
// and use the same hands as the replay driver (cart-driver.js); see also rival-throws.js and rival-tactics.js.

import { EXPRESS_LANE } from './tuning.js';
import { canFitItem, getBasketLoad, getGoodPrice } from './cart-load.js';
import { dodgeSlicks, driveToward, findStripAhead } from './cart-driver.js';
import { getExpressWaypoint } from './express-lane.js';
import { isSmashed, wouldSmash } from './smashed-gate.js';
import { racingLineOf } from './racing-line.js';
import { decideThrow } from './rival-throws.js';
import { paceFor, readTheField } from './rival-tactics.js';
import { valueSideAt } from './value-line.js';

const SEES_GOODS = 34; // metres along the lap
const SHELF_ROOM = 2.2;
const LANE_STRIP = 1.2;

const clampSide = (side, halfWidth) => Math.max(SHELF_ROOM - halfWidth, Math.min(halfWidth - SHELF_ROOM, side));

function appetite({ spec, lap }) {
  return spec.temperament === 'late-sweeper' && lap < 3 ? 6 : spec.targetLoad;
}

// The best good a cart can still swing over to, measured along the aisle so that nobody aims through a shelf.
function chooseGood(racer, state, spline) {
  const { spec } = racer;
  const load = getBasketLoad(racer.basket);
  if (load >= appetite(racer)) return null;
  const isPicky = spec.linePref === 'value' && load > 4; // a slow cart only pays with the dear goods in it
  let best = null;
  let bestScore = 0;
  const consider = (good, bonus) => {
    const ahead = spline.signedDeltaS(racer.trackS, good.s);
    if (ahead < 3 || ahead > SEES_GOODS) return;
    if (Math.abs(good.lateral - racer.lateralOffset) > 1 + ahead * 0.3) return;
    const price = getGoodPrice(good);
    if (isPicky && price < 30) return;
    const score = ((price + 20) * bonus) / (ahead + 6);
    if (score > bestScore && canFitItem(racer.basket, good)) [best, bestScore] = [{ ahead, side: good.lateral }, score];
  };
  for (const item of state.stock.items) if (!item.taken) consider(item, 1);
  const floorBonus = spec.temperament === 'scavenger' ? 2 : 1.2;
  for (const good of state.droppedGoods) if (good.s !== undefined && !(good.rollingHazardTimer > 0)) consider(good, floorBonus);
  return best;
}

function favouriteSide({ spec, gridIndex, lap }) {
  if (spec.linePref === 'value') return 1.6;
  if (spec.linePref === 'fast') return 0;
  if (spec.temperament === 'late-sweeper' && lap === 3) return 1.4;
  return ((gridIndex % 3) - 1) * 0.9;
}

// Everyone keeps to their own strip of the lane, so that carts fly side by side and not in single file.
function besideWaypoint({ x, z, gridIndex }, waypoint) {
  const [toX, toZ] = [waypoint.x - x, waypoint.z - z];
  const aside = (((gridIndex % 3) - 1) * LANE_STRIP) / Math.max(1, Math.hypot(toX, toZ));
  return { x: waypoint.x - toZ * aside, z: waypoint.z + toX * aside, isExpress: true };
}

// `fieldSide` is where the carts around make this one want to be, or null.
function chooseTarget(racer, state, circuit, fieldSide) {
  const { spline } = circuit;
  const { spec, trackS, speed } = racer;
  const load = getBasketLoad(racer.basket);
  const likesExpress = spec.linePref === 'express' || spec.temperament === 'sprinter' || racer.lap >= 3 || (racer.lap === 1 && spec.craft >= 0.6);
  const isInside = Math.abs(racer.lateralOffset) > spline.sampleAtS(trackS).halfWidth - 0.8;
  const isLight = load <= EXPRESS_LANE.maxLoad && (likesExpress || isInside);
  // An open lane has no goods in it: only the full carts that were kept out before go looking for it
  const isFull = spec.linePref === 'value' && load >= appetite(racer) * 0.8;
  const mayTake = (lane) => isLight || (isSmashed(state.smashes, lane) ? isInside || isFull : wouldSmash(racer, load));
  const waypoint = getExpressWaypoint(racer, circuit, mayTake);
  if (waypoint) return besideWaypoint(racer, waypoint);

  const seesStrip = !racer.charge && spec.craft > 0.35 && findStripAhead(racer, circuit);
  const good = racer.charge ? null : seesStrip || chooseGood(racer, state, spline);
  const lookAhead = 7 + speed * 0.42;
  const ahead = good ? Math.max(5, Math.min(lookAhead, good.ahead)) : lookAhead;
  const s = trackS + ahead;
  // Whoever shops for the dear goods follows the painted line to them while there is room in the cart
  const valueSide = spec.linePref === 'value' && load < appetite(racer) ? valueSideAt(circuit, s) : null;
  const side = good ? good.side : fieldSide ?? valueSide ?? racingLineOf(spline).sideAt(s) + favouriteSide(racer);
  return spline.pointAt(s, clampSide(dodgeSlicks(racer, side, state), spline.sampleAtS(s).halfWidth));
}

export function computeRivalInput(racer, state, circuit, dt) {
  const { spec } = racer;
  racer.pace = spec.skill * paceFor(racer, state);
  const field = readTheField(racer, state, circuit, dt);
  const target = chooseTarget(racer, state, circuit, field.side);
  const drifts = spec.temperament === 'drifter' ? 1.3 : 0.5 + 0.5 * spec.craft;
  const keys = driveToward(target, racer, circuit, racer.hands, { drifts });
  return { ...keys, ...decideThrow(racer, state, dt), boostTap: field.boostTap, hopTap: racer.isFlying && spec.craft >= 0.6 };
}
