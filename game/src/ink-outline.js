// Flat printed materials in palette inks only, and the thick brown ink outline around every toy.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { createPrintMaterial } from './halftone-print.js';

const ALLOWED_HEX_SET = new Set(Object.values(HEX));
const MATERIAL_CACHE = new Map();

let sharedInkOutlineMat = null;
let sharedToyMat = null;
let dissolvingToyMat = null;
let dissolvingOutlineMat = null;
let sharedVertexColorMat = null;

function sanitizePaletteHex(colorHex) {
  if (typeof colorHex === 'number' && ALLOWED_HEX_SET.has(colorHex)) {
    return colorHex;
  }
  // Fallback to paper if an unexpected color slips through
  return HEX.paper;
}

export function createMatteMaterial(colorHex, options = {}) {
  const isNeutralMap = Boolean(options.map) && colorHex === 0xffffff;
  const safeHex = options.vertexColors || isNeutralMap ? 0xffffff : sanitizePaletteHex(colorHex);
  const unlit = Boolean(options.unlit);
  const flatShading = options.flatShading ?? true;
  const side = options.side ?? THREE.FrontSide;
  const transparent = Boolean(options.transparent);
  const opacity = options.opacity ?? 1.0;
  const depthWrite = options.depthWrite ?? !transparent;
  const polygonOffset = Boolean(options.polygonOffset);
  const vertexColors = Boolean(options.vertexColors);
  const map = options.map ?? null;

  if (!map && !polygonOffset) {
    const key = `${safeHex}|${unlit}|${flatShading}|${side}|${transparent}|${opacity}|${depthWrite}|${vertexColors}`;
    const cached = MATERIAL_CACHE.get(key);
    if (cached) return cached;

    const mat = unlit
      ? new THREE.MeshBasicMaterial({
          color: safeHex,
          side,
          transparent,
          opacity,
          depthWrite,
          vertexColors,
        })
      : createPrintMaterial({
          color: safeHex,
          flatShading,
          side,
          transparent,
          opacity,
          depthWrite,
          vertexColors,
        });
    MATERIAL_CACHE.set(key, mat);
    return mat;
  }

  const baseParams = {
    color: safeHex,
    side,
    transparent,
    opacity,
    depthWrite,
    vertexColors,
    map,
    polygonOffset,
    polygonOffsetFactor: polygonOffset ? (options.polygonOffsetFactor ?? -1) : 0,
    polygonOffsetUnits: polygonOffset ? (options.polygonOffsetUnits ?? -1) : 0,
  };

  return unlit
    ? new THREE.MeshBasicMaterial(baseParams)
    : createPrintMaterial({ ...baseParams, flatShading });
}

export function getVertexColorMatteMaterial() {
  if (!sharedVertexColorMat) {
    sharedVertexColorMat = createPrintMaterial({
      color: 0xffffff,
      vertexColors: true,
      flatShading: true,
    });
  }
  return sharedVertexColorMat;
}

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
        if (length(dotCell) < 0.72 * smoothstep(4.5, 3.1, 1.0 / gl_FragCoord.w)) discard;`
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
function createInkOutlineMaterial() {
  const material = new THREE.MeshBasicMaterial({ color: HEX.ink, side: THREE.BackSide });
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
        transformed += outlineDir * clamp(0.013 + viewDistance * 0.0021, 0.022, 0.075);`
      );
  };
  material.customProgramCacheKey = () => 'ink-outline';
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

// Merges an array of { geo, colorHex, pos, rot, scale } into one non-indexed vertex-colored BufferGeometry.
export function mergeColoredParts(parts) {
  const prepared = [];
  let totalVerts = 0;
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posV = new THREE.Vector3();
  const scaleV = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    posV.set(part.pos?.[0] ?? 0, part.pos?.[1] ?? 0, part.pos?.[2] ?? 0);
    euler.set(part.rot?.[0] ?? 0, part.rot?.[1] ?? 0, part.rot?.[2] ?? 0);
    quat.setFromEuler(euler);
    scaleV.set(part.scale?.[0] ?? 1, part.scale?.[1] ?? 1, part.scale?.[2] ?? 1);
    mat4.compose(posV, quat, scaleV);
    g.applyMatrix4(mat4);
    g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
    prepared.push({ g, colorHex: sanitizePaletteHex(part.colorHex) });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const { g, colorHex } of prepared) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const count = g.attributes.position.count;
    positions.set(p, offset * 3);
    normals.set(n, offset * 3);
    tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = (offset + i) * 3;
      colors[idx] = tmpColor.r;
      colors[idx + 1] = tmpColor.g;
      colors[idx + 2] = tmpColor.b;
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}
