// Focus lines round the rim of the picture, the way a comic draws speed: a few thin ink ones near top speed, and in a
// boost bold wedges of white card with an ink edge. The middle of the picture, where the race is, stays clean.

import * as THREE from 'three';
import { CART, HEX } from './tuning.js';

const STREAKS = 84;
const REDRAWS_PER_SEC = 12; // like a drawing changed every few frames, not a smooth animation
const CALM_STRENGTH = 0.8; // with reduced motion a boost shows one still drawing
const STARTS_AT_PACE = 0.8;
const FULL_BOOST = 8;
const INK_EDGE = '0.03';

const RIM = /* glsl */ `
attribute float number;
uniform float uStrength;
uniform float uDrawing;
varying float vLayer;
float scatter(float seed) { return fract(sin(seed * 127.1 + uDrawing * 311.7) * 43758.5453); }
void main() {
  vLayer = position.z;
  // Every third line is a wedge of card. It stays where it is and only changes length: bold shapes that jump would flash.
  float isCard = step(mod(number + 0.5, 3.0), 1.0);
  float place = mix(scatter(number), fract(sin(number * 91.7) * 4375.85), isCard);
  float angle = (number + place) / ${STREAKS.toFixed(1)} * 6.28318;
  float point = mix(1.35, mix(0.92, 0.7, isCard) + scatter(number + 7.0) * mix(0.3, 0.16, isCard), sqrt(uStrength));
  float thin = (0.014 + 0.05 * scatter(number + 11.0)) * (0.6 + uStrength * 1.1) * step(scatter(number + 3.0), 0.25 + uStrength * 0.75);
  float card = (0.12 + 0.07 * fract(sin(number * 57.3) * 9137.1)) * smoothstep(0.35, 0.8, uStrength);
  float halfRim = mix(thin, card, isCard);
  // position.x runs 0 (point) to 1 (rim), position.y is the side, position.z is 1 for the white layer:
  // the same wedge drawn a constant ink edge smaller, which leaves nothing of the thin lines.
  float inset = position.z * min(1.0, ${INK_EDGE} / max(halfRim, 0.0001));
  float reach = mix(point, 1.5, max(position.x, inset));
  float width = position.y * position.x * halfRim * (1.0 - inset);
  vec2 along = vec2(cos(angle), sin(angle));
  // An ellipse that touches the middle of all four sides of the picture; its centre is where the aisle vanishes.
  gl_Position = vec4(along * reach + vec2(-along.y, along.x) * width + vec2(0.0, 0.06), 0.0, 1.0);
}`;

const INK = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uPaper;
varying float vLayer;
void main() {
  gl_FragColor = vec4(vLayer > 0.5 ? uPaper : uInk, 1.0);
  #include <colorspace_fragment>
}`;

export function createEdgeStreaks() {
  const wedge = new THREE.InstancedBufferGeometry();
  wedge.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, -1, 0, 1, 1, 0, 0, 0, 1, 1, -1, 1, 1, 1, 1], 3));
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
    if (player && !player.finished && !(player.spinTimer > 0)) {
      const pace = player.speed / CART.baseTopSpeed;
      const rolling = Math.max(0, Math.min(1, (pace - STARTS_AT_PACE) / 0.25)) * 0.3;
      const boost = Math.min(1, player.drift.boostBonus / FULL_BOOST);
      wanted = calm ? boost * CALM_STRENGTH : Math.min(1, rolling + boost * 0.7);
    }
    strength += (wanted - strength) * (1 - Math.exp(-(wanted > strength ? 16 : 5) * dt));
    mesh.visible = strength > 0.03;
    print.uniforms.uStrength.value = strength;
    print.uniforms.uDrawing.value = calm ? 0 : Math.floor(clock * REDRAWS_PER_SEC) % 97;
  }

  return { group: mesh, update, reset: () => { strength = 0; mesh.visible = false; } };
}
