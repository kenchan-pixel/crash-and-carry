// A direct hit: SPLAT! in a starburst, red melon pulp flying in arcs and a puddle on the floor,
// while the victim whirls under a SPIN! star. Reports each crash so the lost goods can fly too.

import * as THREE from 'three';
import { HEX, SPIN_AND_DROP } from './tuning.js';
import { addInkOutline, getToyMaterial } from './ink-outline.js';
import { mergePainted, painted, roundedBox } from './toy-shapes.js';
import { scatter } from './cart-wake.js';

const CHUNKS_PER_CRASH = 14;
const MAX_CRASHES = 6;
const CHUNK_SEC = 0.85;
const PUDDLE_SEC = 5;
const BURST_SEC = 0.5;

function puddleGeometry() {
  const splash = (grow) =>
    Array.from({ length: 22 }, (_, i) => {
      const angle = (i / 22) * Math.PI * 2;
      const r = grow + (i % 2 ? 0.62 : 0.8 + scatter(i) * 0.5);
      return new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r);
    });
  const flat = (grow, hex, y) => painted(new THREE.ShapeGeometry(new THREE.Shape(splash(grow))).rotateX(-Math.PI / 2), hex, [0, y, 0], { ink: 0 });
  return mergePainted([flat(0.1, HEX.ink, 0.036), flat(0, HEX.tomato, 0.05)]);
}

function pulpGeometry() {
  return mergePainted([
    painted(roundedBox(0.3, 0.2, 0.24, 0.06), HEX.tomato),
    painted(roundedBox(0.32, 0.08, 0.26, 0.03), HEX.avocado, [0, -0.1, 0]),
  ]);
}

export function createCrashBursts() {
  const group = new THREE.Group();
  const chunks = new THREE.InstancedMesh(pulpGeometry(), getToyMaterial(), CHUNKS_PER_CRASH * MAX_CRASHES);
  chunks.frustumCulled = false;
  const chunkOutline = addInkOutline(chunks);
  const puddles = new THREE.InstancedMesh(puddleGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), MAX_CRASHES);
  puddles.frustumCulled = false;
  group.add(chunks, puddles);

  const crashes = new Map();
  const matrix = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const tumble = new THREE.Euler();
  const size = new THREE.Vector3();
  let chunkCount = 0;
  let puddleCount = 0;

  function noticeCrashes(racers, events, clock) {
    for (const racer of racers) {
      const known = crashes.get(racer.id);
      if (!(racer.spinTimer > 0) || (known && clock - known.startedAt < SPIN_AND_DROP.spinDurationSec)) continue;
      const age = (racer.spinVisualAngle / (Math.PI * 2)) * SPIN_AND_DROP.spinDurationSec;
      const hit = events.find((event) => event.type === 'spin-hit' && event.racerId === racer.id);
      crashes.set(racer.id, { startedAt: clock - age, x: racer.x, z: racer.z, juicy: hit?.sourceKind !== 'turkey', seed: racer.x });
    }
  }

  function scatterPulp({ x, z, seed }, age) {
    if (chunkCount + CHUNKS_PER_CRASH > CHUNKS_PER_CRASH * MAX_CRASHES) return;
    const shrink = Math.min(1, (1 - age / CHUNK_SEC) * 4);
    for (let i = 0; i < CHUNKS_PER_CRASH; i++) {
      const angle = (i / CHUNKS_PER_CRASH) * Math.PI * 2 + scatter(seed + i) * 0.5;
      const reach = 0.8 + (2.6 + scatter(seed + i + 0.3) * 3.6) * age;
      const height = 0.8 + (4.2 + scatter(seed + i + 0.6) * 3.6) * age - 9.5 * age * age;
      spot.set(x + Math.cos(angle) * reach, Math.max(0.12, height), z + Math.sin(angle) * reach);
      turn.setFromEuler(tumble.set(age * 9 + i, i * 2.1, age * 6));
      size.setScalar((0.8 + scatter(seed + i + 0.8) * 0.9) * shrink);
      chunks.setMatrixAt(chunkCount++, matrix.compose(spot, turn, size));
    }
  }

  function spillPuddle({ x, z }, age) {
    if (puddleCount === MAX_CRASHES) return;
    const spread = 1.5 * Math.min(1, age * 7, (PUDDLE_SEC - age) * 2);
    puddles.setMatrixAt(puddleCount++, matrix.makeScale(spread, 1, spread).setPosition(x, 0, z));
  }

  // Sticks the comic words onto `stickers` and returns the crashes that are still flinging goods about.
  function update(racers, events, clock, stickers) {
    noticeCrashes(racers, events, clock);
    chunkCount = puddleCount = 0;
    const flinging = [];
    for (const [id, crash] of crashes) {
      const age = clock - crash.startedAt;
      if (age > PUDDLE_SEC) crashes.delete(id);
      else if (crash.juicy) spillPuddle(crash, age);
      if (age < CHUNK_SEC) {
        flinging.push({ x: crash.x, z: crash.z, age });
        if (crash.juicy) scatterPulp(crash, age);
      }
      if (age < BURST_SEC) {
        const pop = Math.min(1, age * 12) * (1 + 0.12 * Math.sin(age * 40));
        stickers.stick(crash.juicy ? 'SPLAT!' : 'CRASH!', crash.x, 0.75, crash.z, 1.25 * pop, -0.12, 1.6);
      }
    }
    for (const racer of racers) {
      if (!(racer.spinTimer > 0)) continue;
      const wobble = Math.sin(racer.spinTimer * 18) * 0.2;
      stickers.stick('SPIN!', racer.x, 3.7 + Math.abs(wobble), racer.z, 0.95 + wobble * 0.4, wobble, 0.6);
    }
    chunks.count = chunkOutline.count = chunkCount;
    puddles.count = puddleCount;
    chunks.visible = chunkCount > 0;
    puddles.visible = puddleCount > 0;
    chunks.instanceMatrix.needsUpdate = puddles.instanceMatrix.needsUpdate = true;
    return flinging;
  }

  return { group, update, reset: () => crashes.clear() };
}
