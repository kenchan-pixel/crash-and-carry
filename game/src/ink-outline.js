// The rounded, halftone-inked material of every toy and the thick brown ink outline around it.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { createPrintMaterial } from './halftone-print.js';

let sharedInkOutlineMat = null;
let sharedToyMat = null;
let dissolvingToyMat = null;
let dissolvingOutlineMat = null;
let stickerMat = null;

// A rival who drives between the camera and the player breaks up into newsprint dots instead of
// blocking the view. Wraps whatever shader patch the material already has.
export function dissolveNearEye(material, programName) {
  const earlierPatch = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    earlierPatch.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `void main() {
        vec2 dotCell = fract(mat2(0.891, -0.454, 0.454, 0.891) * gl_FragCoord.xy / 7.0) - 0.5;
        if (length(dotCell) < 0.72 * smoothstep(5.0, 4.1, 1.0 / gl_FragCoord.w)) discard;`
    );
  };
  material.customProgramCacheKey = () => `${programName}-dissolving`;
  return material;
}

// Smooth-shaded ink for rounded toys, so the dot screen wraps around curves instead of stepping.
function createToyMaterial() {
  const material = createPrintMaterial({ color: 0xffffff, vertexColors: true, flatShading: false });
  const printShader = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    printShader(shader);
    // Toys always stand in the light: they take no cast shadows and their light wraps a little from above,
    // so a cart stays bright and readable even when it races through the shade of a shelf.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_pars_begin>', THREE.ShaderChunk.lights_pars_begin.replace('uniform bool receiveShadow;', 'const bool receiveShadow = false;'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(0.0, 0.62, 0.0, 0.0)).xyz);');
  };
  material.customProgramCacheKey = () => 'halftone-toy';
  return material;
}

export function getToyMaterial({ dissolves = false } = {}) {
  if (dissolves) return (dissolvingToyMat ??= dissolveNearEye(createToyMaterial(), 'halftone-toy'));
  return (sharedToyMat ??= createToyMaterial());
}

// Lets only the big shapes of a toy into the shadow pass; tiny parts would cost triangles for nothing.
export function castBigShapesOnly(toy) {
  toy.castShadow = true;
  toy.onBeforeShadow = () => toy.geometry.setDrawRange(0, toy.geometry.userData.shadowCount);
  toy.onAfterShadow = () => toy.geometry.setDrawRange(0, Infinity);
}

// The outline is the same mesh drawn inside out and grown along its `outlineDir` attribute.
// It grows a little with distance, so far carts keep a line you can still see.
function createInkOutlineMaterial({ hex = HEX.ink, metres = 'clamp(0.013 + viewDistance * 0.0021, 0.022, 0.075)', behind = 0 } = {}) {
  const material = new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 outlineDir;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 outlineCentre = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #else
          vec4 outlineCentre = vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        float viewDistance = -(modelViewMatrix * outlineCentre).z;
        transformed += outlineDir * ${metres};`
      );
    if (behind === 0) return;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
        vec4 further = projectionMatrix * (mvPosition - vec4(0.0, 0.0, ${behind.toFixed(1)}, 0.0));
        gl_Position.z = further.z / further.w * gl_Position.w;`
    );
  };
  material.customProgramCacheKey = () => `ink-outline-${behind}`;
  return material;
}

function getInkOutlineMaterial(dissolves) {
  if (dissolves) return (dissolvingOutlineMat ??= dissolveNearEye(createInkOutlineMaterial(), 'ink-outline'));
  return (sharedInkOutlineMat ??= createInkOutlineMaterial());
}

const outlineGeometries = new WeakMap();

function getOutlinedPart(geometry) {
  if (!outlineGeometries.has(geometry)) {
    const inked = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      if (name !== 'color' && name !== 'normal') inked.setAttribute(name, attribute);
    }
    inked.setDrawRange(0, geometry.userData.inkedCount);
    inked.boundingSphere = geometry.boundingSphere;
    outlineGeometries.set(geometry, inked);
  }
  return outlineGeometries.get(geometry);
}

// The white rim of a cut-out sticker round the player's own cart and load, so the eye finds them at once in a full
// aisle. It counts as standing further back: it shows against the store, never between two things in the cart.
export function createStickerEdge(geometry, count) {
  stickerMat ??= createInkOutlineMaterial({ hex: HEX.paperLight, metres: 'clamp(0.03 + viewDistance * 0.0115, 0.05, 0.16)', behind: 2.4 });
  if (count) return new THREE.InstancedMesh(getOutlinedPart(geometry), stickerMat, count);
  return new THREE.SkinnedMesh(getOutlinedPart(geometry), stickerMat);
}

export function addStickerEdge(rig) {
  const toy = rig.children.find(({ isSkinnedMesh, userData }) => isSkinnedMesh && !userData.hasEdge);
  if (!toy) return;
  const edge = createStickerEdge(toy.geometry);
  edge.bind(toy.skeleton, toy.bindMatrix);
  edge.boundingSphere = toy.boundingSphere;
  edge.userData.isInkOutline = edge.userData.hasEdge = toy.userData.hasEdge = true;
  rig.add(edge);
}

// Adds the outline as a child that shares geometry (and skeleton or instances) with the toy.
export function addInkOutline(toy, { dissolves = false } = {}) {
  const geometry = getOutlinedPart(toy.geometry);
  const ink = getInkOutlineMaterial(dissolves);
  let outline;
  if (toy.isSkinnedMesh) {
    outline = new THREE.SkinnedMesh(geometry, ink);
    outline.bind(toy.skeleton, toy.bindMatrix);
    outline.boundingSphere = toy.boundingSphere;
  } else if (toy.isInstancedMesh) {
    outline = new THREE.InstancedMesh(geometry, ink, toy.instanceMatrix.count);
    outline.instanceMatrix = toy.instanceMatrix;
    outline.frustumCulled = toy.frustumCulled;
  } else {
    outline = new THREE.Mesh(geometry, ink);
  }
  outline.userData.isInkOutline = true;
  toy.add(outline);
  return outline;
}
