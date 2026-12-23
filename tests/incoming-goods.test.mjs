// The warning before a thrown good hits, and the track on the floor that shows where it rolls.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCircuit } from '../game/src/circuits/index.js';
import { findIncoming } from '../game/src/incoming-goods.js';
import { rollOn } from '../game/src/thrown-hazards.js';
import { SIM } from '../game/src/tuning.js';

// The shopper drives along +z at 20 m/s; with that heading the right hand side is -x.
const PLAYER = Object.freeze({ id: 'kit', x: 0, z: 0, heading: 0, speed: 20, spinTimer: 0, invulnTimer: 0, finished: false });
const melon = (changes) => ({ uid: 'proj-1', kind: 'watermelon', ownerId: 'dash', x: 0, z: 0, vx: 0, vz: 0, hitIds: new Set(), ...changes });
const warn = (goods, player = {}) => findIncoming({ player: { ...PLAYER, ...player }, itemWorld: { projectiles: [goods].flat() } });

test('a melon coming up from behind is announced about a second before it is there', () => {
  assert.equal(warn(melon({ z: -30, vz: 40 })), null, '1.5 s away');
  const incoming = warn(melon({ z: -20, vz: 40 }));
  assert.ok(Math.abs(incoming.sec - 1) < 1e-9);
  assert.ok(incoming.edge.startsWith('behind'));
  assert.ok(Math.abs(Math.abs(incoming.from) - Math.PI) < 1e-9);
});

test('the warning stands at the edge the good comes from', () => {
  assert.equal(warn(melon({ z: 20, vz: -14 })).edge, 'ahead');
  assert.equal(warn(melon({ x: -10, vx: 15, vz: 20 })).edge, 'right');
  assert.equal(warn(melon({ x: 10, vx: -15, vz: 20 })).edge, 'left');
  assert.equal(warn(melon({ x: -2, z: -12, vz: 40 })).edge, 'behind-right');
  assert.equal(warn(melon({ x: 2, z: -12, vz: 40 })).edge, 'behind-left');
});

test('no warning of a good that misses, rolls away, is your own, has hit you already or cannot hurt you', () => {
  assert.equal(warn(melon({ x: 4, z: -12, vz: 40 })), null, 'passes four metres off');
  assert.equal(warn(melon({ z: 5, vz: 40 })), null, 'rolls away');
  assert.equal(warn(melon({ z: -12, vz: 40, ownerId: 'kit' })), null, 'your own');
  assert.equal(warn(melon({ z: -12, vz: 40, hitIds: new Set(['kit']) })), null, 'has hit you');
  assert.equal(warn(melon({ z: -12, vz: 40 }), { invulnTimer: 1 }), null, 'you are safe that long');
  assert.equal(warn(melon({ z: -12, vz: 40 }), { finished: true }), null);
});

test('of two goods the one that arrives first is announced', () => {
  const late = melon({ uid: 'late', z: -20, vz: 40 });
  const soon = melon({ uid: 'soon', kind: 'turkey', z: 12, vz: -14 });
  assert.deepEqual([warn([late, soon]).uid, warn([soon, late]).uid, warn([late, soon]).kind], ['soon', 'soon', 'turkey']);
});

test('the track on the floor is where the melon really rolls, shelves included', () => {
  const { spline } = createCircuit('fresh-hall');
  const start = spline.pointAt(60, 0);
  const real = { x: start.x, z: start.z, vx: start.rightX * 30, vz: start.rightZ * 30 };
  const drawn = { ...real };
  let nearS = null;
  for (let tick = 0; tick < 60; tick++) {
    rollOn(real, spline, SIM.fixedDt);
    nearS = rollOn(drawn, spline, SIM.fixedDt, nearS).s;
  }
  assert.ok(Math.hypot(real.x - drawn.x, real.z - drawn.z) < 1e-6);
  const { lateral, frame } = spline.projectPoint(real.x, real.z);
  assert.ok(Math.abs(lateral) <= frame.halfWidth);
});
