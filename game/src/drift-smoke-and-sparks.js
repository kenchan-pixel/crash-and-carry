// Drifting: fat cream smoke puffs roll off both rear tyres, and star sparks fly from the outside wheel.
// Stars grow and change ink with the three charge tiers: paper, mustard, tomato.

import * as THREE from 'three';
import { DRIFT, HEX } from './tuning.js';
import { besideCart, cartPoseAgo, scatter } from './cart-wake.js';
import { cloudCutout, createCutoutBatch, starCutout } from './paper-cutouts.js';

const PUFF = { every: 0.036, life: 0.55, carried: 0.76, capacity: 200 };
const SPARK = { every: 0.03, life: 0.42, carried: 0.62, capacity: 160 };
const TIER_INK = [null, HEX.paper, HEX.mustard, HEX.tomato];
const REAR_WHEEL = { side: 0.84, behind: -1.15 };

function createEmitter({ every, life, capacity }) {
  const pieces = Array.from({ length: capacity }, () => ({ bornAt: -Infinity, x: 0, z: 0, vx: 0, vz: 0, seed: 0, tier: 0 }));
  const lastBirth = new Map();
  let cursor = 0;
  return {
    pieces,
    // Calls `spawn` for every piece due since the last look; the first look fills in the recent past.
    catchUp(racerId, clock, activeFor, spawn) {
      let birth = (lastBirth.get(racerId) ?? clock - Math.min(activeFor, life)) + every;
      for (; birth <= clock; birth += every) {
        const piece = pieces[cursor % capacity];
        cursor += 1;
        piece.bornAt = birth;
        piece.seed = cursor;
        spawn(piece, clock - birth);
        lastBirth.set(racerId, birth);
      }
    },
    stop: (racerId) => lastBirth.delete(racerId),
    reset() {
      cursor = 0;
      lastBirth.clear();
      for (const piece of pieces) piece.bornAt = -Infinity;
    },
  };
}

export function createDriftSmokeAndSparks() {
  const group = new THREE.Group();
  const puffs = createEmitter(PUFF);
  const sparks = createEmitter(SPARK);
  const clouds = createCutoutBatch(cloudCutout(), PUFF.capacity);
  const stars = createCutoutBatch(starCutout(), SPARK.capacity + 8);
  group.add(clouds.mesh, stars.mesh);
  const pose = {};
  const wheel = {};

  function leaveWheel(piece, racer, age, side, carried) {
    cartPoseAgo(racer, age, pose);
    besideCart(pose, side, REAR_WHEEL.behind, wheel);
    piece.x = wheel.x;
    piece.z = wheel.z;
    piece.vx = Math.sin(pose.travelHeading) * racer.speed * carried + Math.cos(pose.noseHeading) * side * 3;
    piece.vz = Math.cos(pose.travelHeading) * racer.speed * carried - Math.sin(pose.noseHeading) * side * 3;
  }

  function emit(racer, clock, calm) {
    const { drift } = racer;
    if (!drift.active || racer.speed < DRIFT.minSpeed) {
      puffs.stop(racer.id);
      sparks.stop(racer.id);
      return;
    }
    puffs.catchUp(racer.id, clock, drift.chargeSec + 0.3, (piece, age) => {
      leaveWheel(piece, racer, age, piece.seed % 2 ? REAR_WHEEL.side : -REAR_WHEEL.side, PUFF.carried);
    });
    if (drift.tier === 0 || calm) return;

    // Turning right throws the weight, and the sparks, onto the left wheel
    const outside = drift.direction * REAR_WHEEL.side;
    sparks.catchUp(racer.id, clock, drift.chargeSec - DRIFT.tierTimes[0], (piece, age) => {
      leaveWheel(piece, racer, age, piece.seed % 4 ? outside : -outside, SPARK.carried);
      const spread = (scatter(piece.seed) - 0.5) * 5;
      piece.vx += Math.cos(racer.heading) * spread;
      piece.vz -= Math.sin(racer.heading) * spread;
      piece.tier = drift.tier;
    });
    besideCart(cartPoseAgo(racer, 0, pose), outside * 1.12, REAR_WHEEL.behind - 0.25, wheel);
    const flicker = 1 + Math.sin(clock * 38) * 0.16;
    stars.hold(wheel.x, 0.38, wheel.z, (0.34 + drift.tier * 0.15) * flicker, clock * 9, TIER_INK[drift.tier], 1.2);
  }

  function update(racers, clock, calm) {
    clouds.clear();
    stars.clear();
    for (const racer of racers) emit(racer, clock, calm);
    for (const { bornAt, x, z, vx, vz, seed } of puffs.pieces) {
      const age = clock - bornAt;
      const t = age / PUFF.life;
      if (t >= 1) continue;
      const size = (0.24 + 0.34 * Math.sqrt(t)) * (0.75 + scatter(seed) * 0.55) * Math.min(1, (1 - t) * 3.2);
      clouds.hold(x + vx * age, 0.1 + size * 0.7 + t * 0.35, z + vz * age, size, scatter(seed + 0.5) * 6.3);
    }
    for (const { bornAt, x, z, vx, vz, seed, tier } of sparks.pieces) {
      const age = clock - bornAt;
      const t = age / SPARK.life;
      if (t >= 1) continue;
      const height = 0.2 + (3.4 + scatter(seed + 0.3) * 3.4) * age - 11 * age * age;
      const size = (0.17 + tier * 0.075) * (1.15 - t * 0.7);
      stars.hold(x + vx * age, Math.max(0.12, height), z + vz * age, size, seed + age * 11, TIER_INK[tier], 0.7);
    }
    clouds.print();
    stars.print();
  }

  function reset() {
    puffs.reset();
    sparks.reset();
  }

  return { group, update, reset };
}
