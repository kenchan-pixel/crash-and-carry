// Ink focus lines round the rim of the picture, the way a comic draws speed: a few thin ones near top speed,
// a full bristling ring in a boost. The middle of the picture, where the race is, stays clean.

import * as THREE from 'three';
import { CART, HEX } from './tuning.js';

const STREAKS = 84;
const REDRAWS_PER_SEC = 15; // like a drawing changed every few frames, not a smooth animation
const STARTS_AT_PACE = 0.8;
const FULL_BOOST = 8;

const RIM = /* glsl */ `
attribute float number;
uniform float uStrength;
uniform float uDrawing;
varying float vNumber;
float scatter(float seed) { return fract(sin(seed * 127.1 + uDrawing * 311.7) * 43758.5453); }
void main() {
  vNumber = number;
  float angle = (number + scatter(number)) / ${STREAKS.toFixed(1)} * 6.28318;
  // position.x runs 0 (point) to 1 (rim), position.y is half the width
  float point = mix(1.3, 0.74 + scatter(number + 7.0) * 0.36, sqrt(uStrength));
  float shown = step(scatter(number + 3.0), 0.25 + uStrength * 0.75);
  float reach = mix(point, 1.6, position.x);
  float width = position.y * position.x * (0.008 + 0.024 * scatter(number + 11.0)) * (0.6 + uStrength * 1.1) * shown;
  vec2 along = vec2(cos(angle), sin(angle));
  // An ellipse that touches the middle of all four sides of the picture; its centre is where the aisle vanishes.
  gl_Position = vec4(along * reach + vec2(-along.y, along.x) * width + vec2(0.0, 0.06), 0.0, 1.0);
}`;

const INK = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uPaper;
varying float vNumber;
void main() {
  gl_FragColor = vec4(mod(vNumber + 0.5, 5.0) < 1.0 ? uPaper : uInk, 1.0);
  #include <colorspace_fragment>
}`;

export function createEdgeStreaks() {
  const wedge = new THREE.InstancedBufferGeometry();
  wedge.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, -1, 0, 1, 1, 0], 3));
  wedge.setAttribute('number', new THREE.InstancedBufferAttribute(Float32Array.from({ length: STREAKS }, (_, i) => i), 1));
  wedge.instanceCount = STREAKS;
  const print = new THREE.ShaderMaterial({
    uniforms: {
      uStrength: { value: 0 },
      uDrawing: { value: 0 },
      uInk: { value: new THREE.Color(HEX.ink) },
      uPaper: { value: new THREE.Color(HEX.paper) },
    },
    vertexShader: RIM,
    fragmentShader: INK,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(wedge, print);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  mesh.visible = false;
  let strength = 0;

  function update(player, clock, dt, calm) {
    let wanted = 0;
    if (player && !calm && !player.finished && !(player.spinTimer > 0)) {
      const pace = player.speed / CART.baseTopSpeed;
      const rolling = Math.max(0, Math.min(1, (pace - STARTS_AT_PACE) / 0.25)) * 0.3;
      wanted = Math.min(1, rolling + Math.min(1, player.drift.boostBonus / FULL_BOOST) * 0.7);
    }
    strength += (wanted - strength) * (1 - Math.exp(-(wanted > strength ? 16 : 5) * dt));
    mesh.visible = strength > 0.03;
    print.uniforms.uStrength.value = strength;
    print.uniforms.uDrawing.value = Math.floor(clock * REDRAWS_PER_SEC) % 97;
  }

  return { group: mesh, update, reset: () => { strength = 0; mesh.visible = false; } };
}
