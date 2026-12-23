// Boosting: two long flames, ragged tomato outside and a smooth hot core inside, fan out from the rear tyres, and
// brown speed lines rush past the shopper's cart. In a slipstream the lines hug the cart, in teal.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';
import { createSpeedStreaks } from './speed-streaks.js';

const RIBBONS_PER_CART = 2;
const MAX_RIBBONS = 16;
const LINES = 14;
const SLIP_LINES = 8;
const MOST_LINES = 64;
// How far (rad) a flame points out to its side and up. The shopper's own lick up past the cart instead of hiding under
// the sum; a rival's lie low, because seen from behind a rising flame is only a thin edge.
const OWN_FLAMES = { splay: 0.52, rise: 0.36 };
const RIVAL_FLAMES = { splay: 0.3, rise: -0.13 };
// Edges as [sideways, backwards] in metres
const FLAME = [
  [-0.3, 0], [-0.54, 0.9], [-0.36, 1.5], [-0.56, 2.5], [-0.26, 2.7], [-0.3, 3.5], [0, 4.7],
  [0.12, 3.3], [0.34, 3.6], [0.28, 2.3], [0.54, 1.9], [0.52, 0.8], [0.3, 0],
];
const CORE = [[-0.26, 0], [-0.36, 0.7], [-0.27, 1.7], [0, 3.1], [0.27, 1.7], [0.36, 0.7], [0.26, 0]];

// Each ink lies a hair above the wider one below it, like overprinted colours.
function flameGeometry() {
  const position = [];
  const color = [];
  const overprint = (edge, widen, reach, hex, height) => {
    const shape = new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x * widen, z * reach)));
    const flat = new THREE.ShapeGeometry(shape).toNonIndexed().attributes.position;
    const shade = new THREE.Color(hex);
    for (let i = 0; i < flat.count; i++) {
      position.push(flat.getX(i), height, -flat.getY(i));
      color.push(shade.r, shade.g, shade.b);
    }
  };
  overprint(FLAME, 1.32, 1.08, HEX.ink, 0);
  overprint(FLAME, 1.06, 1, HEX.tomato, 0.03);
  overprint(CORE, 1.05, 1, HEX.mustard, 0.06);
  overprint(CORE, 0.62, 0.66, HEX.paper, 0.09);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function createBoostFlames() {
  const group = new THREE.Group();
  const flames = new THREE.InstancedMesh(flameGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), MAX_RIBBONS);
  const streaks = createSpeedStreaks(MOST_LINES);
  flames.frustumCulled = false;
  group.add(flames, streaks.mesh);
  const cart = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const lean = new THREE.Euler();
  const size = new THREE.Vector3();

  function placeFlames({ splay, rise }, clock, strength, first, calm) {
    for (let n = 0; n < RIBBONS_PER_CART; n++) {
      const side = n ? 1 : -1;
      const flicker = calm ? 1 : 1 + Math.sin(clock * 47 + n * 2.1) * 0.1;
      const flap = calm ? 0 : Math.sin(clock * 31 + n);
      spot.set(side * 0.72, 0.62, -1.5);
      turn.setFromEuler(lean.set(rise, side * -splay, side * 0.2, 'YXZ'));
      size.set(side * (0.82 + 0.08 * flap), 1, 0.84 * strength * flicker);
      flames.setMatrixAt(first + n, local.compose(spot, turn, size).premultiply(cart));
    }
  }

  function drawSpeedLines(racer, clock) {
    for (let i = 0; i < LINES; i++) {
      const run = (scatter(i) + clock * (1.7 + scatter(i + 0.4))) % 1;
      const side = (i % 2 ? 1 : -1) * (2.3 + scatter(i + 0.2) * 2.8);
      streaks.draw(racer, side, 0.12 + scatter(i + 0.7) * 1.5, 9 - run * 13, 1.6 + scatter(i + 0.9) * 2.6, 0.055, HEX.ink);
    }
  }

  // Air bent round the cart by the one in front: close arcs over the flanks and the roof.
  function drawSlipstream(racer, clock) {
    for (let i = 0; i < SLIP_LINES; i++) {
      const run = (scatter(i + 0.1) + clock * (2.1 + scatter(i + 0.6))) % 1;
      const round = ((i + 0.5) / SLIP_LINES) * Math.PI;
      const bulge = 1 + 0.35 * Math.sin(run * Math.PI);
      streaks.draw(racer, Math.cos(round) * 1.7 * bulge, 0.3 + Math.sin(round) * 2 * bulge, 5 - run * 5, 2.4 * racer.slipstream, 0.03, i % 3 ? HEX.teal : HEX.paper);
    }
  }

  function update(racers, clock, calm) {
    let count = 0;
    streaks.clear();
    for (const racer of racers) {
      if (racer.slipstream > 0.3 && !calm && !racer.finished) drawSlipstream(racer, clock);
      const left = racer.drift.boostTimer;
      if (left <= 0 || racer.finished || count >= MAX_RIBBONS) continue;
      cart.makeRotationY(racer.heading - racer.drift.visualSlipRad).setPosition(racer.x, racer.height, racer.z);
      placeFlames(racer.isPlayer ? OWN_FLAMES : RIVAL_FLAMES, clock, Math.min(1, 0.35 + left * 2), count, calm);
      count += RIBBONS_PER_CART;
      if (racer.isPlayer && !calm) drawSpeedLines(racer, clock);
    }
    flames.count = count;
    flames.visible = count > 0;
    flames.instanceMatrix.needsUpdate = true;
    streaks.print();
  }

  return { group, update };
}
