// The pull of a slipstream, drawn: fat teal streaks tear loose behind the cart in front, rush at the one that
// hangs on to it and part around its flanks. One draw for all of them.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';
import { cartInFront } from './slipstream.js';

const STREAKS = 16; // behind the player's cart
const RIVAL_STREAKS = 6;
const MOST_CARTS = 8;
const HEAD_AT = -0.32; // its thickest place, in lengths from the middle
const SHOWS_FROM = 0.3; // of the full pull

// A comet with its head at the back, where it is going; the brown rim is a bigger one turned inside out.
function streakGeometry() {
  const position = [];
  const color = [];
  const diamond = new THREE.OctahedronGeometry(0.5).attributes.position;
  const layer = (thick, long, hex, isRim) => {
    const ink = new THREE.Color(hex).toArray();
    for (let i = 0; i < diamond.count; i++) {
      const from = isRim ? i - (i % 3) + (2 - (i % 3)) : i;
      const z = diamond.getZ(from) || HEAD_AT;
      position.push(diamond.getX(from) * thick, diamond.getY(from) * thick, z * long);
      color.push(...ink);
    }
  };
  layer(1.5, 1.05, HEX.ink, true);
  layer(1, 1, 0xffffff, false);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function createSlipstreamPull() {
  const mesh = new THREE.InstancedMesh(streakGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), STREAKS * MOST_CARTS);
  mesh.name = 'slipstream_pull';
  mesh.frustumCulled = false;
  const inks = [HEX.tealBright, HEX.tealBright, HEX.tealBright, HEX.tealBright, HEX.paper].map((hex) => new THREE.Color(hex));
  mesh.setColorAt(0, inks[0]);
  const matrix = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const lean = new THREE.Euler(0, 0, 0, 'YXZ');
  const size = new THREE.Vector3();
  let count = 0;

  function drawPull(racer, front, clock) {
    const streaks = racer.isPlayer ? STREAKS : RIVAL_STREAKS;
    const [dx, dz] = [front.x - racer.x, front.z - racer.z];
    const gap = Math.hypot(dx, dz);
    const heading = Math.atan2(dx, dz);
    const [sin, cos] = [dx / gap, dz / gap];
    const [from, to] = [gap - 1.2, -2.2];
    for (let i = 0; i < streaks && count < STREAKS * MOST_CARTS; i++) {
      const run = (i / streaks + clock * (1.5 + scatter(i) * 0.5)) % 1;
      const ahead = from + (to - from) * run;
      const way = i % 2 ? 1 : -1;
      // Narrow behind the cart in front, wide enough to pass the one behind
      const side = way * (0.6 + 1.05 * THREE.MathUtils.smoothstep(run, 0, 0.6) + scatter(i + 0.3) * 0.7);
      const height = 0.25 + scatter(i + 0.6) * 1.5;
      const grows = Math.min(1, run * 5, (1 - run) * 5) * racer.slipstream;
      spot.set(racer.x + cos * side + sin * ahead, height, racer.z - sin * side + cos * ahead);
      turn.setFromEuler(lean.set(0, heading - way * 0.12, 0));
      size.set(0.25 * grows, 0.25 * grows, 3.6 * grows);
      mesh.setMatrixAt(count, matrix.compose(spot, turn, size));
      mesh.setColorAt(count++, inks[i % 5]);
    }
  }

  function update(racers, clock, calm) {
    count = 0;
    for (const racer of racers) {
      if (calm || racer.finished || racer.slipstream < SHOWS_FROM) continue;
      const front = cartInFront(racer, racers);
      if (front) drawPull(racer, front, clock);
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }

  return { group: mesh, update };
}
