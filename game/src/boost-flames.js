// Boosting: two bold flame ribbons, tomato outside and mustard inside, whip out behind the rear tyres,
// and long brown speed lines rush past the shopper's cart.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';

const RIBBONS_PER_CART = 2;
const MAX_RIBBONS = 16;
const LINES = 22;
// Flame edge as [sideways, backwards] in metres
const FLAME = [
  [-0.3, 0], [-0.42, 0.7], [-0.26, 1.1], [-0.36, 1.75], [-0.12, 1.95], [-0.08, 2.9],
  [0.12, 2.1], [0.26, 2.35], [0.24, 1.45], [0.4, 1.2], [0.42, 0.5], [0.3, 0],
];

// Each ink lies a hair above the wider one below it, like overprinted colours.
function flameGeometry() {
  const position = [];
  const color = [];
  const overprint = (widen, reach, hex, height) => {
    const shape = new THREE.Shape(FLAME.map(([x, z]) => new THREE.Vector2(x * widen, z * reach)));
    const flat = new THREE.ShapeGeometry(shape).toNonIndexed().attributes.position;
    const shade = new THREE.Color(hex);
    for (let i = 0; i < flat.count; i++) {
      position.push(flat.getX(i), height, -flat.getY(i));
      color.push(shade.r, shade.g, shade.b);
    }
  };
  overprint(1.36, 1.1, HEX.ink, 0);
  overprint(1.1, 1, HEX.tomato, 0.03);
  overprint(0.74, 0.74, HEX.mustard, 0.06);
  overprint(0.36, 0.42, HEX.paper, 0.09);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function createBoostFlames() {
  const group = new THREE.Group();
  const flames = new THREE.InstancedMesh(flameGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), MAX_RIBBONS);
  const lines = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: HEX.ink }), LINES);
  flames.frustumCulled = lines.frustumCulled = false;
  group.add(flames, lines);
  const cart = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const lean = new THREE.Euler();
  const size = new THREE.Vector3();

  function placeFlames(clock, strength, first) {
    for (let n = 0; n < RIBBONS_PER_CART; n++) {
      const side = n ? 1 : -1;
      const flicker = 1 + Math.sin(clock * 47 + n * 2.1) * 0.12;
      spot.set(side * 0.72, 0.62, -1.5);
      turn.setFromEuler(lean.set(-0.16, side * -0.1, side * 0.12));
      size.set(side * (1 + 0.1 * Math.sin(clock * 31 + n)), 1, 0.84 * strength * flicker);
      flames.setMatrixAt(first + n, local.compose(spot, turn, size).premultiply(cart));
    }
  }

  function placeSpeedLines(clock) {
    for (let i = 0; i < LINES; i++) {
      const run = (scatter(i) + clock * (1.7 + scatter(i + 0.4))) % 1;
      const side = (i % 2 ? 1 : -1) * (1.7 + scatter(i + 0.2) * 3.2);
      spot.set(side, 0.15 + scatter(i + 0.7) * 2.7, 9 - run * 13);
      size.set(0.045, 0.045, 1.6 + scatter(i + 0.9) * 2.6);
      lines.setMatrixAt(i, local.compose(spot, turn.identity(), size).premultiply(cart));
    }
  }

  function update(racers, clock, calm) {
    let count = 0;
    lines.visible = false;
    for (const racer of racers) {
      const left = racer.drift.boostTimer;
      if (left <= 0 || calm || racer.finished || count >= MAX_RIBBONS) continue;
      cart.makeRotationY(racer.heading - racer.drift.visualSlipRad).setPosition(racer.x, 0, racer.z);
      placeFlames(clock, Math.min(1, 0.35 + left * 2), count);
      count += RIBBONS_PER_CART;
      if (racer.isPlayer) {
        lines.visible = true;
        placeSpeedLines(clock);
      }
    }
    flames.count = count;
    flames.visible = count > 0;
    flames.instanceMatrix.needsUpdate = true;
    lines.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}
