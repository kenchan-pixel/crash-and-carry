// The moving dangers of the later departments: forklifts that cross the Loading Bay aisle and the
// Closing Bell shutters that knock the top item off a cart stacked too high to pass under.
// The Frozen Vault's burst sack of peas lies still, see pea-spill.js.

import { getBasketLoad, popTopItem } from './cart-load.js';
import { stepPeaSpill } from './pea-spill.js';

const CROSSING_SEC = 2.6;
const FORKLIFT_REACH = 2.2;
const FORKLIFT_OFFSET_SEC = 3.1;
const SHUTTER_REACH = 1.9;
const SHUTTER_COOLDOWN_SEC = 3.5;

export function createForkliftStates(crossings = []) {
  return crossings.map((crossing) => ({
    id: crossing.id,
    active: false,
    warning: false,
    dir: 1,
    x: crossing.x,
    z: crossing.z,
    lateral: -crossing.halfWidth - 2.5,
    heading: crossing.heading,
  }));
}

export function shutterMaxLoad(gate, lap) {
  return gate.loadThresholds[Math.min(gate.loadThresholds.length, Math.max(1, lap)) - 1];
}

// Each period: warning lights, then one crossing. The next period it drives back the other way.
function moveForklift(crossing, forklift, clockSec) {
  const { periodSec, warnSec, halfWidth } = crossing;
  const t = clockSec % periodSec;
  forklift.dir = Math.floor(clockSec / periodSec) % 2 === 0 ? 1 : -1;
  forklift.warning = t < warnSec;
  forklift.active = t >= warnSec && t < warnSec + CROSSING_SEC;
  const across = forklift.active ? ((t - warnSec) / CROSSING_SEC) * 2 - 1 : forklift.warning ? -1 : 1;
  const span = halfWidth + (forklift.active ? 2.2 : 2.6);
  forklift.lateral = forklift.dir * across * span;
  forklift.x = crossing.x + crossing.rightX * forklift.lateral;
  forklift.z = crossing.z + crossing.rightZ * forklift.lateral;
}

function stepForklifts(state, crossings, spinOut) {
  const leadingLap = state.racers.reduce((lap, racer) => Math.max(lap, racer.lap), 1);
  crossings.forEach((crossing, i) => {
    const forklift = state.forkliftStates[i];
    if (leadingLap < crossing.activeFromLap) return;
    moveForklift(crossing, forklift, state.raceElapsedSec + i * FORKLIFT_OFFSET_SEC);
    if (!forklift.active) return;
    for (const racer of state.racers) {
      if (racer.finished || racer.invulnTimer > 0) continue;
      if ((racer.x - forklift.x) ** 2 + (racer.z - forklift.z) ** 2 > FORKLIFT_REACH ** 2) continue;
      const event = spinOut(racer);
      if (event) state.eventsQueue.push(event);
    }
  });
}

function scrapeTopItem(state, racer) {
  const item = popTopItem(racer.basket);
  if (!item) return;
  const [backX, backZ] = [-Math.sin(racer.heading), -Math.cos(racer.heading)];
  state.droppedGoods.push({
    uid: item.uid,
    goodId: item.goodId,
    golden: item.golden,
    x: racer.x + backX * 1.6,
    z: racer.z + backZ * 1.6,
    vx: backX * 2.5,
    vz: backZ * 2.5,
    pickupDelay: 0.7,
    rollingHazardTimer: 0,
    ownerId: racer.id,
    source: 'shutter',
  });
  state.eventsQueue.push({ type: 'shutter-scrape', racerId: racer.id, isPlayer: racer.isPlayer, goodId: item.goodId, x: racer.x, z: racer.z });
}

function stepShutters(state, circuit, dt) {
  for (const [key, left] of state.shutterCooldowns) {
    if (left <= dt) state.shutterCooldowns.delete(key);
    else state.shutterCooldowns.set(key, left - dt);
  }
  for (const gate of circuit.shutterGates) {
    for (const racer of state.racers) {
      const key = `${gate.id}:${racer.id}`;
      if (racer.finished || state.shutterCooldowns.has(key)) continue;
      if (getBasketLoad(racer.basket) <= shutterMaxLoad(gate, racer.lap)) continue;
      const isUnder = Math.abs(circuit.spline.signedDeltaS(racer.trackS, gate.s)) < SHUTTER_REACH;
      if (!isUnder || Math.abs(racer.lateralOffset) > gate.halfWidth + 0.5) continue;
      state.shutterCooldowns.set(key, SHUTTER_COOLDOWN_SEC);
      scrapeTopItem(state, racer);
    }
  }
}

export function stepDepartmentHazards(state, circuit, dt, spinOut) {
  if (circuit.forkliftCrossings) stepForklifts(state, circuit.forkliftCrossings, spinOut);
  if (circuit.shutterGates) stepShutters(state, circuit, dt);
  if (circuit.iceZones) stepPeaSpill(state, circuit);
}
