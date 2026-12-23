// Drifting: fat cream smoke puffs roll off both rear tyres, and star sparks fly from the outside wheel.
// Stars, a glow at the wheel and every other puff take the ink of the charge tier: mustard, then tomato, then teal
// with white starbursts, each bigger than the one before.

import * as THREE from 'three';
import { DRIFT, HEX } from './tuning.js';
import { besideCart, cartPoseAgo, scatter } from './cart-wake.js';
import { cloudCutout, createCutoutBatch, starCutout } from './paper-cutouts.js';

const PUFF = { every: 0.036, life: 0.55, carried: 0.74, capacity: 200 };
const SPARK = { every: 0.04, life: 0.45, carried: 0.8, capacity: 160 };
const TIER_INK = [null, HEX.mustard, HEX.tomato, HEX.teal];
const SPARK_SIZE = [0, 0.16, 0.21, 0.27]; // a trail at the wheel: big ones would hide the cart that made them
const GLOW_SIZE = [0, 0.55, 0.85, 1.15];
const GLOW_HEART = [null, HEX.paper, HEX.mustard, HEX.paper];
const TOP_TIER = TIER_INK.length - 1;
const MOST_GLOWS = 32;
const REAR_WHEEL = { side: 0.84, behind: -1.15 };

function createEmitter({ every, life, capacity }) {
  const pieces = Array.from({ length: capacity }, () => ({ bornAt: -Infinity, x: 0, z: 0, vx: 0, vz: 0, seed: 0, racerId: '', tier: 0 }));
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
  const stars = createCutoutBatch(starCutout(), SPARK.capacity);
  const glows = createCutoutBatch(starCutout(9, 0.62, 0.8), MOST_GLOWS);
  group.add(clouds.mesh, stars.mesh, glows.mesh);
  const pose = {};
  const wheel = {};
  const tierNow = new Map();

  function leaveWheel(piece, racer, age, side, carried) {
    piece.racerId = racer.id;
    piece.tier = 0;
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
    if (drift.tier === 0) return;

    // Turning right throws the weight, and the sparks, onto the left wheel
    const outside = drift.direction * REAR_WHEEL.side;
    cartPoseAgo(racer, 0, pose);
    glowAt(outside, drift.tier, GLOW_SIZE[drift.tier], calm ? 0 : clock);
    if (drift.tier === TOP_TIER) glowAt(-outside, drift.tier, GLOW_SIZE[drift.tier] * 0.7, calm ? 0 : clock);
    if (calm) return;
    sparks.catchUp(racer.id, clock, drift.chargeSec - DRIFT.tierTimes[0], (piece, age) => {
      const side = piece.seed % 4 ? outside : -outside;
      leaveWheel(piece, racer, age, side, SPARK.carried);
      const spread = (scatter(piece.seed) - 0.5) * 3;
      piece.vx += Math.cos(racer.heading) * (side * 2.5 + spread);
      piece.vz -= Math.sin(racer.heading) * (side * 2.5 + spread);
    });
  }

  // A burst that burns at the tyre: the tier's own ink round a white heart, a mustard one in the red.
  function glowAt(side, tier, size, clock) {
    besideCart(pose, side * (1.35 + size * 0.45), REAR_WHEEL.behind + 0.35, wheel); // the bigger, the farther from the number plate
    const flicker = 1 + Math.sin(clock * 38) * 0.12;
    glows.hold(wheel.x, 0.7, wheel.z, size * flicker, clock * 5, TIER_INK[tier], 0.3);
    glows.hold(wheel.x, 0.7, wheel.z, size * 0.52 * flicker, -clock * 5, GLOW_HEART[tier], 0.45);
  }

  // Whatever is still in the air changes ink the moment its cart reaches the next tier, and keeps it after the kick.
  function tierOf(piece) {
    piece.tier = Math.max(piece.tier, tierNow.get(piece.racerId) ?? 0);
    return piece.tier;
  }

  function update(racers, clock, calm) {
    clouds.clear();
    stars.clear();
    glows.clear();
    for (const racer of racers) {
      tierNow.set(racer.id, racer.drift.tier);
      emit(racer, clock, calm);
    }
    for (const puff of puffs.pieces) {
      const { bornAt, x, z, vx, vz, seed } = puff;
      const age = clock - bornAt;
      const t = age / PUFF.life;
      if (t >= 1) continue;
      const size = (0.2 + 0.3 * Math.sqrt(t)) * (0.75 + scatter(seed) * 0.55) * Math.min(1, (1 - t) * 3.2);
      clouds.hold(x + vx * age, 0.1 + size * 0.7 + t * 0.55, z + vz * age, size, scatter(seed + 0.5) * 6.3, (seed % 4 > 1 && TIER_INK[tierOf(puff)]) || 0xffffff);
    }
    for (const spark of sparks.pieces) {
      const { bornAt, x, z, vx, vz, seed } = spark;
      const age = clock - bornAt;
      const t = age / SPARK.life;
      if (t >= 1) continue;
      const tier = tierOf(spark);
      const height = 0.2 + (2.6 + scatter(seed + 0.3) * 2.6 + tier * 0.6) * age - 11 * age * age;
      const size = SPARK_SIZE[tier] * (1.15 - t * 0.7);
      const ink = tier === TOP_TIER && seed % 3 === 0 ? HEX.paper : TIER_INK[tier];
      stars.hold(x + vx * age, Math.max(0.12, height), z + vz * age, size, seed + age * 11, ink, 0.7);
    }
    clouds.print();
    stars.print();
    glows.print();
  }

  function reset() {
    puffs.reset();
    sparks.reset();
  }

  return { group, update, reset };
}
