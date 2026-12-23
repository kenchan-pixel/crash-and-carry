// Where a rolling melon or a sliding turkey is going: a red and white barrier tape on the floor ahead of it, bent
// wherever it will bounce off a shelf. The bars lie still and the melon eats them up. One draw for all of them.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { rollOn } from './thrown-hazards.js';

const BARS = 9;
const PITCH = 1.05; // metres from bar to bar
const FIRST_BAR = 1.3; // metres ahead of the melon's middle
const WIDE = 1.7;
const MOST_GOODS = 10;
const LOOK_STEP = 0.5; // metres
const STRAIGHT = Math.ceil((FIRST_BAR + BARS * PITCH) / LOOK_STEP) + 1;

// A slanted bar, printed in the ink of its copy over a brown one that shows as its rim.
function barGeometry() {
  const position = [];
  const color = [];
  const layer = (grow, hex, y) => {
    const [half, long, slant] = [WIDE / 2 + grow, PITCH * 0.36 + grow, 0.22];
    const [nearLeft, nearRight, farRight, farLeft] = [[half, -long - slant], [-half, -long + slant], [-half, long + slant], [half, long - slant]];
    for (const [x, z] of [nearLeft, farRight, nearRight, nearLeft, farLeft, farRight]) position.push(x, y, z);
    const ink = new THREE.Color(hex).toArray();
    for (let i = 0; i < 6; i++) color.push(...ink);
  };
  layer(0.13, HEX.ink, 0.1);
  layer(0, 0xffffff, 0.115);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function createProjectileTracks() {
  const bars = new THREE.InstancedMesh(barGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), BARS * MOST_GOODS);
  bars.name = 'projectile_tracks';
  bars.frustumCulled = false;
  const inks = [new THREE.Color(HEX.tomato), new THREE.Color(HEX.paper)];
  bars.setColorAt(0, inks[0]);
  const path = Array.from({ length: STRAIGHT + 1 }, () => ({ x: 0, z: 0 }));
  const matrix = new THREE.Matrix4();
  let count = 0;

  // The same rolling and bouncing as in the rules, on a copy.
  function lookAhead({ x, z, vx, vz }, speed, spline) {
    const ghost = { x, z, vx, vz };
    let nearS = null;
    for (const spot of path) {
      Object.assign(spot, { x: ghost.x, z: ghost.z });
      nearS = rollOn(ghost, spline, LOOK_STEP / speed, nearS).s;
    }
  }

  function layTrack(good, spline) {
    const speed = Math.hypot(good.vx, good.vz);
    if (speed < 1) return;
    lookAhead(good, speed, spline);
    const rolled = (10 - good.ttl) * speed; // metres so far, give or take a constant
    const passedBars = Math.floor(rolled / PITCH);
    for (let i = 0; i < BARS && count < BARS * MOST_GOODS; i++) {
      const ahead = FIRST_BAR + (i + 1) * PITCH - (rolled - passedBars * PITCH);
      const at = Math.min(path.length - 2, Math.floor(ahead / LOOK_STEP));
      const [a, b] = [path[at], path[at + 1]];
      const share = ahead / LOOK_STEP - at;
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [sin, cos] = [(b.x - a.x) / length, (b.z - a.z) / length];
      const taper = Math.min(1, (FIRST_BAR + BARS * PITCH - ahead) / (PITCH * 2.5) + 0.1); // runs out to a point
      matrix.set(
        cos * taper, 0, sin, a.x + (b.x - a.x) * share,
        0, 1, 0, 0,
        -sin * taper, 0, cos, a.z + (b.z - a.z) * share,
        0, 0, 0, 1
      );
      bars.setMatrixAt(count, matrix);
      bars.setColorAt(count++, inks[Math.abs(passedBars + i) % 2]);
    }
  }

  function follow({ itemWorld, circuit }) {
    count = 0;
    for (const good of itemWorld.projectiles) layTrack(good, circuit.spline);
    bars.count = count;
    bars.visible = count > 0;
    bars.instanceMatrix.needsUpdate = bars.instanceColor.needsUpdate = true;
  }

  return { mesh: bars, follow };
}
