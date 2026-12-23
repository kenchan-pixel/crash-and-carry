// The jump in every EXPRESS lane. Behind the gate a ramp throws a light cart over the stock piled up in the lane.
// SPACE in the air is a stunt, and a landing with a stunt in it kicks harder than one without.

import { RAMP } from './physics-tuning.js';
import { applyBoost, cancelDriftCharge } from './drift-boost.js';

const legsOf = ({ entryPos, midPos, exitPos }) => [[entryPos, midPos], [midPos, exitPos]];

// Where a point is in the lane: metres from its entry along the middle, how far off the middle, and which leg.
export function placeInLane(lane, x, z) {
  let best = null;
  let before = 0;
  for (const [from, to] of legsOf(lane)) {
    const [dirX, dirZ] = [to.x - from.x, to.z - from.z];
    const length = Math.hypot(dirX, dirZ) || 1;
    const share = ((x - from.x) * dirX + (z - from.z) * dirZ) / length ** 2;
    const held = Math.max(0, Math.min(1, share));
    const [middleX, middleZ] = [from.x + dirX * held, from.z + dirZ * held];
    const off = Math.hypot(x - middleX, z - middleZ);
    if (!best || off < best.off) best = { along: before + share * length, off, share, middleX, middleZ, heading: Math.atan2(dirX, dirZ) };
    before += length;
  }
  return best;
}

// The middle of the lane so many metres from its entry.
export function pointInLane(lane, along) {
  const [[entry, mid], [, exit]] = legsOf(lane);
  const first = Math.hypot(mid.x - entry.x, mid.z - entry.z);
  const [from, to, metres] = along < first ? [entry, mid, along] : [mid, exit, along - first];
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  return { x: from.x + Math.sin(heading) * metres, z: from.z + Math.cos(heading) * metres, heading };
}

// Metres from the lane's entry to the gate, the foot and lip of the ramp, and the landing.
export function rampOf({ entryPos, gatePos }) {
  const gateAt = Math.hypot(gatePos.x - entryPos.x, gatePos.z - entryPos.z);
  const footAt = gateAt + RAMP.behindGate;
  const lipAt = footAt + RAMP.length;
  return { gateAt, footAt, lipAt, landAt: lipAt + RAMP.flight };
}

// Height above the floor for a cart that took the ramp: up its curve, then an arc down to the landing.
export function heightInLane({ footAt, lipAt, landAt }, along) {
  if (along <= footAt || along >= landAt) return 0;
  if (along <= lipAt) return RAMP.rise * ((along - footAt) / RAMP.length) ** 1.6;
  const flown = (along - lipAt) / RAMP.flight;
  return (1 - flown) * (RAMP.rise + 4 * RAMP.arch * flown);
}

export function noseUpInLane(ramp, along) {
  return Math.atan2(heightInLane(ramp, along + 0.6) - heightInLane(ramp, along - 0.6), 1.2);
}

// The same flight for something that only knows where it is on the floor plan, such as the TIME TRIAL ghost.
export function flightOver(lanes, x, z) {
  for (const lane of lanes) {
    const { along, off } = placeInLane(lane, x, z);
    const ramp = rampOf(lane);
    if (off > lane.halfWidth + 1.5 || along <= ramp.footAt || along >= ramp.landAt) continue;
    return { height: heightInLane(ramp, along), noseUp: noseUpInLane(ramp, along), isFlying: along > ramp.lipAt };
  }
  return { height: 0, noseUp: 0, isFlying: false };
}

function setDown(racer) {
  Object.assign(racer, { isFlying: false, height: 0, noseUp: 0, stuntAt: null });
}

// A cart that left the lane in any other way than over the landing: spun back, or put back on the road.
export const endJump = (racer) => setDown(racer);

// One tick of a cart between the gate and the landing. Returns what happened: 'jump', 'stunt', 'landing' or null.
export function stepJump(racer, ramp, along, wantsStunt, dt) {
  if (along >= ramp.landAt) {
    if (!racer.isFlying) return null;
    const hasStunt = racer.stuntAt !== null;
    setDown(racer);
    const { boostSec, boostSpeed } = hasStunt ? RAMP.stuntLanding : RAMP.landing;
    applyBoost(racer.drift, boostSec, boostSpeed);
    return { type: 'landing', hasStunt };
  }
  if (along <= ramp.footAt) {
    setDown(racer);
    return null;
  }
  racer.height = heightInLane(ramp, along);
  racer.noseUp = noseUpInLane(ramp, along);
  racer.speed = Math.max(racer.speed, Math.min(RAMP.leastSpeed, racer.speed + RAMP.beltPull * dt));
  if (along <= ramp.lipAt) return null;

  let news = null;
  if (!racer.isFlying) {
    racer.isFlying = true;
    cancelDriftCharge(racer.drift);
    news = { type: 'jump' };
  } else if (wantsStunt && racer.stuntAt === null && along < ramp.landAt - RAMP.stuntRoom) {
    racer.stuntAt = along;
    news = { type: 'stunt' };
  }
  // Whatever rolls over the floor passes underneath
  racer.invulnTimer = Math.max(racer.invulnTimer, 0.1);
  if (racer.stuntAt !== null && !(racer.spinTimer > 0)) {
    const done = (along - racer.stuntAt) / (ramp.landAt - racer.stuntAt);
    racer.spinVisualAngle = Math.PI * 2 * (1 - (1 - done) ** 2);
  }
  return news;
}
