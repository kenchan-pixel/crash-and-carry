// One hit, one spin: a round paper arrow lies on the floor about the whirling cart and fills with ink as it turns,
// so a single picture says "once round", while small stars circle over the shopper's head.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { createCutoutBatch, starCutout } from './paper-cutouts.js';

const MOST_SPINS = 8;
const RADIUS = 2.75;
const HALF_BAND = 0.42;
const INK_EDGE = 0.16;
const HEAD = { half: 0.95, long: 1.1 }; // radius it sticks out either way, metres from its foot to its tip
const START = -0.65; // the arrow begins and ends on the picture's right, where neither the cart nor the sum covers it
const SWEEP = 5.05; // rad from its tail to the foot of its head
const SMOOTHNESS = 56;
const FLOOR_GAP = 0.07;
const POP_IN_SEC = 0.1;
const STARS = 5;
const STAR_TURNS_PER_SEC = 0.9;

// Seen from above the cart turns against the clock, and so does the arrow. `along` says how full it must be to be inked.
function arrowGeometry() {
  const position = [];
  const color = [];
  const along = [];
  const full = SWEEP + HEAD.long / RADIUS;
  const point = (angle, r, lift, shade) => {
    position.push(Math.sin(START + angle) * r, lift, Math.cos(START + angle) * r);
    color.push(shade.r, shade.g, shade.b);
    along.push(angle / full);
  };
  const layer = (hex, lift, grow) => {
    const shade = new THREE.Color(hex);
    const edge = grow / RADIUS;
    const [inner, outer] = [RADIUS - HALF_BAND - grow, RADIUS + HALF_BAND + grow];
    const step = (SWEEP + edge) / SMOOTHNESS;
    for (let i = 0; i < SMOOTHNESS; i++) {
      const [from, to] = [i * step - edge, (i + 1) * step - edge];
      point(from, inner, lift, shade); point(from, outer, lift, shade); point(to, outer, lift, shade);
      point(from, inner, lift, shade); point(to, outer, lift, shade); point(to, inner, lift, shade);
    }
    // The head: a triangle whose ink edge needs more room at its sharp corners than along its foot
    point(SWEEP - edge, RADIUS - HEAD.half - grow * 2, lift, shade);
    point(SWEEP - edge, RADIUS + HEAD.half + grow * 2, lift, shade);
    point(SWEEP + HEAD.long / RADIUS + edge * 1.6, RADIUS, lift, shade);
  };
  layer(HEX.ink, 0, INK_EDGE);
  layer(HEX.paper, 0.02, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  return geometry;
}

function arrowMaterial() {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const filling = new THREE.Color(HEX.mustard);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFilling = { value: filling };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float along;\nattribute float turned;\nvarying float vLeft;\nvoid main() {\nvLeft = along - turned;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uFilling;\nvarying float vLeft;\nvoid main() {')
      // Only the white card takes the filling; its ink edge is far darker
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vLeft < 0.0 && vColor.r > 0.5 ? uFilling : vColor;');
  };
  return material;
}

export function createSpinArrow() {
  const geometry = arrowGeometry();
  const turned = new THREE.InstancedBufferAttribute(new Float32Array(MOST_SPINS), 1);
  geometry.setAttribute('turned', turned);
  const arrows = new THREE.InstancedMesh(geometry, arrowMaterial(), MOST_SPINS);
  arrows.frustumCulled = false;
  const stars = createCutoutBatch(starCutout(5, 0.5, 0.68), MOST_SPINS * STARS);
  const group = new THREE.Group();
  group.add(arrows, stars.mesh);
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();

  function circleStars(racer, calm) {
    const round = calm ? 0 : racer.spinTimer * STAR_TURNS_PER_SEC * Math.PI * 2;
    for (let i = 0; i < STARS; i++) {
      const angle = round + (i / STARS) * Math.PI * 2;
      stars.hold(racer.x + Math.cos(angle) * 1.25, racer.height + 3.05, racer.z + Math.sin(angle) * 1.25, 0.34, angle, i % 2 ? HEX.paper : HEX.mustard, 0.3);
    }
  }

  function update(racers, calm) {
    let count = 0;
    stars.clear();
    for (const racer of racers) {
      if (!(racer.spinTimer > 0) || racer.finished || count === MOST_SPINS) continue;
      const share = racer.spinVisualAngle / (Math.PI * 2);
      const pop = calm ? 1 : Math.min(1, 0.4 + (share * 0.9) / POP_IN_SEC);
      matrix.makeRotationY(racer.heading).scale(size.set(pop, 1, pop)).setPosition(racer.x, racer.height + FLOOR_GAP, racer.z);
      arrows.setMatrixAt(count, matrix);
      turned.setX(count, share);
      count += 1;
      circleStars(racer, calm);
    }
    arrows.count = count;
    arrows.visible = count > 0;
    arrows.instanceMatrix.needsUpdate = turned.needsUpdate = true;
    stars.print();
  }

  return { group, update };
}
