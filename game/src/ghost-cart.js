// The TIME TRIAL ghost: the player's own cart printed as a loose teal dot screen you can see through.
// The dots shrink to nothing when it is on top of the player or right in front of the eye.

import * as THREE from 'three';
import { assembleRig } from './cart-models.js';
import { expressLanesOf } from './express-lane.js';
import { isSmashed } from './smashed-gate.js';
import { flightOver } from './ramp-jump.js';
import { HEX, RACERS } from './tuning.js';

const HIDDEN_WITHIN = 2.2;
const FULL_BEYOND = 6.5;
const STANDARD_CART = { wheels: 0, basket: 0, sneakers: 0, gloves: 0 };

const shown = { value: 0 };

function printLoosely(material, name, earlierPatch = null, colorCode = '') {
  material.onBeforeCompile = (shader, renderer) => {
    earlierPatch?.call(material, shader, renderer);
    shader.uniforms.uGhostShown = shown;
    shader.uniforms.uGhostInk = { value: new THREE.Color(HEX.teal) };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float uGhostShown;
      uniform vec3 uGhostInk;
      void main() {
        vec2 dotCell = fract(mat2(0.891, -0.454, 0.454, 0.891) * gl_FragCoord.xy / 6.0) - 0.5;
        if (length(dotCell) > 0.5 * uGhostShown * smoothstep(5.0, 8.0, 1.0 / gl_FragCoord.w)) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colorCode}`);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

function buildGhost() {
  const rig = assembleRig(RACERS.find((racer) => racer.isPlayer), STANDARD_CART);
  const toyDots = printLoosely(new THREE.MeshBasicMaterial({ vertexColors: true }), 'ghost-toy', null, 'diffuseColor.rgb = uGhostInk * (0.8 + 1.6 * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));');
  let lineDots = null;
  rig.group.traverse((part) => {
    if (!part.isMesh) return;
    part.castShadow = false;
    if (part.userData.isInkOutline) {
      lineDots ??= printLoosely(new THREE.MeshBasicMaterial({ color: HEX.ink, side: THREE.BackSide }), 'ghost-line', part.material.onBeforeCompile);
      part.material = lineDots;
    } else if (part.isSkinnedMesh) part.material = toyDots;
    else part.visible = false;
  });
  return rig;
}

export function createGhostCart(scene) {
  let rig = null;
  const pretendRacer = { x: 0, z: 0, heading: 0, speed: 0, basket: { items: [] } };

  // Built with the first ghost there is to race, before the start and never on the track.
  function prepare(hasGhost) {
    if (hasGhost && !rig) {
      rig = buildGhost();
      scene.add(rig.group);
    }
    if (rig) rig.group.visible = false;
  }

  function follow(pose, { player, circuit, smashes }, dt) {
    if (!rig) return;
    const distance = pose ? Math.hypot(pose.x - player.x, pose.z - player.z) : 0;
    shown.value = THREE.MathUtils.smoothstep(distance, HIDDEN_WITHIN, FULL_BEYOND);
    rig.group.visible = shown.value > 0.02;
    if (pose) rig.updateVisuals(Object.assign(pretendRacer, pose, flightOver(expressLanesOf(circuit).filter((lane) => !isSmashed(smashes, lane)), pose.x, pose.z)), dt);
  }

  return { prepare, follow };
}
