// The kick of a boost: a ragged ring of white paper with an ink edge bursts open round the tail of the cart.
// It stands upright across the aisle with an empty middle, so the cart, its number and its goods stay in view.

import * as THREE from 'three';
import { HEX } from './tuning.js';

const RING_SEC = 0.32;
const MOST_RINGS = 8;
const NEW_PUSH_SEC = 0.15; // a boost clock that jumps up by this much is a fresh boost, not the same one running out
const TEETH = 18;
const BEHIND = 1.1;

// Flat bands stacked like overprinted card. The inner edge is even, the outer one is torn into teeth.
function ringGeometry() {
  const position = [];
  const color = [];
  const band = (inner, tooth, valley, hex, lift) => {
    const shade = new THREE.Color(hex);
    const corner = (i, r) => [Math.cos((i / TEETH) * Math.PI) * r, Math.sin((i / TEETH) * Math.PI) * r, lift];
    for (let i = 0; i < TEETH * 2; i++) {
      const [from, to] = i % 2 ? [valley, tooth] : [tooth, valley];
      position.push(...corner(i, inner), ...corner(i, from), ...corner(i + 1, to));
      position.push(...corner(i, inner), ...corner(i + 1, to), ...corner(i + 1, inner));
      for (let n = 0; n < 6; n++) color.push(shade.r, shade.g, shade.b);
    }
  };
  band(0.8, 1.08, 0.93, HEX.ink, 0);
  band(0.84, 1, 0.885, HEX.paper, -0.03);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function createBoostShockRing() {
  const rings = new THREE.InstancedMesh(ringGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), MOST_RINGS);
  rings.frustumCulled = false;
  const pushes = new Map(); // racer id -> { left: boost clock at the last look, startedAt }
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();

  function whenPushed(racer, clock) {
    const left = racer.drift.boostTimer;
    const known = pushes.get(racer.id);
    if (!known) {
      pushes.set(racer.id, { left, startedAt: -Infinity });
      return -Infinity;
    }
    if (left > known.left + NEW_PUSH_SEC) known.startedAt = clock;
    known.left = left;
    return known.startedAt;
  }

  function update(racers, clock, calm) {
    let count = 0;
    for (const racer of racers) {
      const age = clock - whenPushed(racer, clock);
      if (age >= RING_SEC || calm || racer.finished || racer.spinTimer > 0 || count === MOST_RINGS) continue;
      const t = age / RING_SEC;
      const radius = 1.4 + 2.1 * (1 - (1 - t) ** 2);
      const flat = Math.min(1, (1 - t) * 3); // folds shut at the end instead of fading: paper does not fade
      matrix.makeRotationY(racer.heading).scale(size.set(radius, radius * flat, 1));
      matrix.setPosition(racer.x - Math.sin(racer.heading) * BEHIND, racer.height + 1.15, racer.z - Math.cos(racer.heading) * BEHIND);
      rings.setMatrixAt(count++, matrix);
    }
    rings.count = count;
    rings.visible = count > 0;
    rings.instanceMatrix.needsUpdate = true;
  }

  return { group: rings, update, reset: () => pushes.clear() };
}
