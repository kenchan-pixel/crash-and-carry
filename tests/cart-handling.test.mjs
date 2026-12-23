// How the cart feels, in numbers: what weight costs, how wide it turns, and that a drift is a slide along an
// arc and never a spin on the spot.

import test from 'node:test';
import assert from 'node:assert/strict';
import { stepCartPhysics } from '../game/src/cart-handling.js';
import { pushBasketItem } from '../game/src/cart-load.js';
import { createDriftState } from '../game/src/drift-boost.js';
import { DRIFT, SIM } from '../game/src/tuning.js';

const DT = SIM.fixedDt;
const LEFT_OR_RIGHT = [-1, 1];

// A shop floor without shelves: every spot is the middle of an endless straight aisle.
const openFloor = {
  totalLength: 1e6,
  spline: {
    projectPoint: (x, z) => ({ s: z, lateral: 0, frame: { x, z, rightX: -1, rightZ: 0, heading: 0, halfWidth: 1e6 } }),
    sampleAtS: (s) => ({ x: 0, z: s, heading: 0, halfWidth: 1e6 }),
    signedDeltaS: (a, b) => b - a,
  },
};

function cart({ load = 0, speed = 0 } = {}) {
  const basket = { capacity: 20, items: [] };
  for (let i = 0; i < load; i++) pushBasketItem(basket, { uid: `roll-${i}`, goodId: 'tp' });
  return {
    basket, speed, x: 0, z: 0, heading: 0, trackS: 0, lateralOffset: 0, totalProgress: 0,
    drift: createDriftState(), push: { mode: 'seated' }, spinTimer: 0, invulnTimer: 0, slowTimer: 0, slowFactor: 1, stuckTimer: 0,
  };
}

function drive(racer, keys, sec, onTick) {
  for (let i = 0; i < Math.round(sec / DT); i++) {
    stepCartPhysics(racer, { throttle: 1, brake: 0, steer: 0, drift: false, ...keys }, openFloor, DT);
    onTick?.(racer);
  }
  return racer;
}

const noseOf = (racer) => racer.heading - racer.drift.visualSlipRad;

test('an empty cart is quick and fast, a full one slow and heavy, and throwing goods away is felt at once', () => {
  const secondsTo = (racer, top) => {
    let sec = 0;
    while (racer.speed < top - 0.05 && sec < 10) { drive(racer, {}, DT); sec += DT; }
    return sec;
  };
  assert.ok(Math.abs(secondsTo(cart(), 30) - 1.6) < 0.05);
  assert.ok(Math.abs(secondsTo(cart({ load: 20 }), 23) - 3.2) < 0.05);
  const heavy = drive(cart({ load: 20 }), {}, 4);
  heavy.basket.items.length = 8;
  assert.ok(drive(heavy, {}, 0.4).speed > 25.5, 'three metres a second within half a second');
});

test('a cart bites at low speed and sweeps wide at top speed', () => {
  const rateAt = (load, speed) => {
    const racer = cart({ load, speed });
    drive(racer, { steer: 1 }, DT);
    return -racer.heading / DT;
  };
  assert.ok(rateAt(0, 8) > 2.4);
  for (const [load, top] of [[0, 30], [10, 26.5], [20, 23]]) {
    assert.ok(rateAt(load, top) > 1.3 && rateAt(load, top) < 1.55, `${load} load: ${rateAt(load, top)} rad/s`);
  }
});

for (const side of LEFT_OR_RIGHT) {
  test(`a drift to the ${side > 0 ? 'right' : 'left'} travels along an arc with the nose turned into it`, () => {
    const racer = drive(cart(), {}, 2);
    let metres = 0;
    let last = { x: racer.x, z: racer.z };
    const start = { ...last };
    drive(racer, { steer: side * 0.3, drift: true }, 1.2, () => {
      metres += Math.hypot(racer.x - last.x, racer.z - last.z);
      const course = Math.atan2(racer.x - last.x, racer.z - last.z);
      assert.ok(Math.abs(course - racer.heading) < 0.02, 'the cart goes where its heading says');
      last = { x: racer.x, z: racer.z };
    });
    assert.ok(racer.speed > 29.5, 'no speed is lost');
    assert.ok(metres > 33 && Math.hypot(racer.x - start.x, racer.z - start.z) > 24, 'it covers ground');
    const slip = ((racer.heading - noseOf(racer)) * side * 180) / Math.PI;
    assert.ok(slip > 25 && slip < 35, `the nose points ${slip} degrees into the bend`);
    assert.equal(Math.sign(-racer.heading), side);
  });
}

test('steering in tightens the arc of a drift, steering out opens it', () => {
  const radius = (steer) => {
    const racer = drive(cart(), {}, 2);
    drive(racer, { steer: 1, drift: true }, 0.1);
    const before = racer.heading;
    drive(racer, { steer, drift: true }, 1);
    return (racer.speed * 1) / (before - racer.heading);
  };
  const [tight, plain, wide] = [radius(1), radius(0), radius(-1)];
  assert.ok(tight > 12 && tight < 17, `${tight} m`);
  assert.ok(plain > 20 && plain < 28, `${plain} m`);
  assert.ok(wide > 55, `${wide} m`);
});

test('letting go snaps the nose back along the path and kicks, harder for every charge tier', () => {
  [0.7, 1.3, 2.1].forEach((sec, i) => {
    const racer = drive(cart(), {}, 2);
    drive(racer, { steer: 0.5, drift: true }, sec);
    assert.equal(racer.drift.tier, i + 1);
    drive(racer, {}, 0.25);
    assert.ok(Math.abs(racer.drift.visualSlipRad) < 0.02);
    assert.ok(Math.abs(racer.speed - 30 - DRIFT.boostSpeeds[i]) < 0.1, `tier ${i + 1}: ${racer.speed} m/s`);
    drive(racer, {}, 3);
    assert.ok(racer.speed < 30.1);
  });
});
