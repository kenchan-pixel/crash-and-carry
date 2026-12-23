// The Loading Bay's conveyor belts bring fresh stock: every six seconds a big good rolls in at the start of a belt
// and rides along it. Whoever drives into it first has it; what nobody wants stays on the floor behind the belt.

const EVERY_SEC = 6;
const BELT_SPEED = 7; // m/s
const MOST_WAITING = 3;
const BESIDE_MIDDLE = 2.4;
const FREIGHT = Object.freeze(['tv', 'watermelon', 'vacuum', 'soda', 'turkey']);

export const createBeltDeliveries = () => ({ sent: 0, waitedSec: 0 });

function sendGood(state, spline, zone) {
  const { beltDeliveries: belts, stock, droppedGoods, seed } = state;
  belts.sent += 1;
  stock.deliveredCount = belts.sent;
  const good = {
    uid: `belt-${belts.sent}`,
    goodId: FREIGHT[(seed + belts.sent) % FREIGHT.length],
    golden: false,
    x: 0, z: 0, s: zone.startS + 1, lateral: belts.sent % 2 ? BESIDE_MIDDLE : -BESIDE_MIDDLE,
    vx: 0, vz: 0,
    pickupDelay: 0,
    rollingHazardTimer: 0,
    ownerId: null,
    source: 'belt',
    ridesTo: zone.endS,
  };
  moveTo(good, spline, good.s);
  droppedGoods.push(good);
  state.eventsQueue.push({ type: 'belt-delivery', goodId: good.goodId, x: good.x, z: good.z });
}

function moveTo(good, spline, s) {
  const { x, z } = spline.pointAt(s, good.lateral);
  Object.assign(good, { x, z, s: spline.wrapS(s) });
}

export function stepBeltDeliveries(state, circuit, dt) {
  const zones = circuit.conveyorZones;
  if (!zones?.length) return;
  const { spline } = circuit;
  for (const good of state.droppedGoods) {
    if (good.ridesTo === undefined) continue;
    if (spline.signedDeltaS(good.s, good.ridesTo) <= 0) delete good.ridesTo;
    else moveTo(good, spline, good.s + BELT_SPEED * dt);
  }
  const belts = state.beltDeliveries;
  belts.waitedSec += dt;
  if (belts.waitedSec < EVERY_SEC) return;
  belts.waitedSec = 0;
  const waiting = state.droppedGoods.filter(({ source }) => source === 'belt').length;
  if (waiting < MOST_WAITING) sendGood(state, spline, zones[belts.sent % zones.length]);
}
