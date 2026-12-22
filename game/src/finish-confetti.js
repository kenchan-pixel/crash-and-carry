// Paper confetti that keeps falling over the shopper from the moment they cross the checkout line.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { scatter } from './cart-wake.js';

const PIECES = 170;
const CEILING = 6.4;
const FALL_SEC = 3.4;
const SPREAD = 13;
const INKS = [HEX.orange, HEX.mustard, HEX.tomato, HEX.teal, HEX.paper, HEX.rivalPink];

export function createFinishConfetti() {
  const paper = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.15), paper, PIECES);
  mesh.frustumCulled = false;
  const ink = new THREE.Color();
  for (let i = 0; i < PIECES; i++) mesh.setColorAt(i, ink.setHex(INKS[i % INKS.length]));
  const matrix = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const tumble = new THREE.Euler();
  const size = new THREE.Vector3();

  function update(racers, clock, calm) {
    const shopper = calm ? null : racers.find((racer) => racer.isPlayer && racer.finished);
    mesh.visible = Boolean(shopper);
    if (!shopper) return;
    for (let i = 0; i < PIECES; i++) {
      const fall = (scatter(i) + (clock / FALL_SEC) * (0.8 + scatter(i + 0.2) * 0.4)) % 1;
      const sway = Math.sin(fall * 9 + i) * 0.35;
      spot.set(shopper.x + (scatter(i + 0.4) - 0.5) * SPREAD + sway, CEILING * (1 - fall), shopper.z + (scatter(i + 0.6) - 0.5) * SPREAD);
      turn.setFromEuler(tumble.set(fall * 14 + i, i * 1.7, fall * 9));
      mesh.setMatrixAt(i, matrix.compose(spot, turn, size.setScalar(0.8 + scatter(i + 0.8) * 0.9)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { group: mesh, update };
}
