// Flat paper shapes that always face the shopper: comic smoke puffs, stars and everything else that is
// cut out of card and held up in front of the camera. One shape and any number of copies = one draw.

import * as THREE from 'three';
import { HEX } from './tuning.js';

const LAYER_GAP = 0.03;

// Rewrites a basic material so instances stand upright to the eye at `placement` (x, y, z, size).
// `rollAndPull` turns the shape in the picture and lifts it towards the eye without resizing it.
// `sizeLimit` keeps a cutout from filling the view: its radius never passes that share of its distance.
export function turnTowardsEye(shader, sizeLimit = 100) {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute vec4 placement;\nattribute vec2 rollAndPull;\nvoid main() {')
    .replace(
      '#include <project_vertex>',
      `vec4 mvPosition = viewMatrix * vec4(placement.xyz, 1.0);
      float c = cos(rollAndPull.x), s = sin(rollAndPull.x);
      mvPosition.xy += mat2(c, s, -s, c) * position.xy * min(placement.w, max(0.0, -mvPosition.z) * ${sizeLimit.toFixed(2)});
      mvPosition.xyz *= 1.0 - min(0.6, (rollAndPull.y + position.z) / max(1.0, -mvPosition.z));
      gl_Position = projectionMatrix * mvPosition;`
    );
}

export function createPlacements(geometry, capacity) {
  const placement = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const rollAndPull = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  geometry.setAttribute('placement', placement);
  geometry.setAttribute('rollAndPull', rollAndPull);
  geometry.instanceCount = 0;
  let count = 0;
  return {
    clear() {
      count = 0;
    },
    // Returns the slot used, or -1 when the batch is full.
    add(x, y, z, size, roll, pull) {
      if (count >= capacity) return -1;
      placement.setXYZW(count, x, y, z, size);
      rollAndPull.setXY(count, roll, pull);
      return count++;
    },
    upload() {
      geometry.instanceCount = count;
      placement.needsUpdate = rollAndPull.needsUpdate = true;
      return count;
    },
  };
}

// Stacks filled polygons, bottom layer first. A layer without `hex` takes each copy's own ink.
function layeredGeometry(layers, corners) {
  const position = [];
  const color = [];
  const shade = new THREE.Color();
  layers.forEach(({ radiusAt, hex = 0xffffff, shiftX = 0, shiftY = 0 }, depth) => {
    const rim = (i) => {
      const angle = (i / corners) * Math.PI * 2;
      const r = radiusAt(i % corners, angle);
      return [shiftX + Math.cos(angle) * r, shiftY + Math.sin(angle) * r, depth * LAYER_GAP];
    };
    const rgb = shade.setHex(hex).toArray();
    for (let i = 0; i < corners; i++) {
      position.push(shiftX, shiftY, depth * LAYER_GAP, ...rim(i), ...rim(i + 1));
      color.push(...rgb, ...rgb, ...rgb);
    }
  });
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

export function cloudCutout() {
  const scallop = (scale) => (_, angle) => scale * (0.8 + 0.2 * Math.abs(Math.sin(angle * 3)));
  return layeredGeometry(
    [
      { radiusAt: scallop(1), hex: HEX.ink },
      { radiusAt: scallop(0.87), hex: HEX.floorB },
      { radiusAt: scallop(0.7), hex: HEX.paper, shiftX: -0.05, shiftY: 0.12 },
    ],
    30
  );
}

// `filling` is how far the coloured star reaches into the ink one behind it.
export function starCutout(points = 5, waist = 0.48, filling = 0.7) {
  const star = (scale) => (i) => scale * (i % 2 ? waist : 1);
  return layeredGeometry([{ radiusAt: star(1), hex: HEX.ink }, { radiusAt: star(filling) }], points * 2);
}

export function createCutoutBatch(geometry, capacity) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    turnTowardsEye(shader);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 cardInk;\nvoid main() {')
      .replace('#include <color_vertex>', 'vColor = color * cardInk;');
  };
  material.customProgramCacheKey = () => 'paper-cutout';
  const placements = createPlacements(geometry, capacity);
  const inks = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  geometry.setAttribute('cardInk', inks);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const paint = new THREE.Color();

  return {
    mesh,
    clear: placements.clear,
    hold(x, y, z, size, roll = 0, hex = 0xffffff, pull = 0) {
      const slot = placements.add(x, y, z, size, roll, pull);
      if (slot >= 0) paint.setHex(hex).toArray(inks.array, slot * 3);
    },
    print() {
      inks.needsUpdate = true;
      mesh.visible = placements.upload() > 0;
    },
  };
}
