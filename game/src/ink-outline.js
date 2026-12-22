// 1970s flat-matte material helpers, ink-outline inflation, vertex-color part merger,
// and flat ground shadows. Strictly enforces the CRASH & CARRY palette and matte rules.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { createPrintMaterial } from './halftone-print.js';

const ALLOWED_HEX_SET = new Set(Object.values(HEX));
const MATERIAL_CACHE = new Map();
const INFLATED_GEO_CACHE = new WeakMap();

let sharedInkOutlineMat = null;
let sharedShadowGeo = null;
let sharedShadowMat = null;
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

function getInkOutlineMaterial() {
  if (!sharedInkOutlineMat) {
    sharedInkOutlineMat = new THREE.MeshBasicMaterial({
      color: HEX.ink,
      side: THREE.BackSide,
    });
  }
  return sharedInkOutlineMat;
}

function buildInflatedGeometry(sourceGeo, thickness) {
  let byThickness = INFLATED_GEO_CACHE.get(sourceGeo);
  if (!byThickness) {
    byThickness = new Map();
    INFLATED_GEO_CACHE.set(sourceGeo, byThickness);
  }
  const key = Math.round(thickness * 10000);
  const cached = byThickness.get(key);
  if (cached) return cached;

  const geo = sourceGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;

  // Average normals per quantized vertex position so sharp edges inflate without cracking
  const buckets = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    let acc = buckets.get(k);
    if (!acc) {
      acc = [0, 0, 0];
      buckets.set(k, acc);
    }
    acc[0] += norm.getX(i);
    acc[1] += norm.getY(i);
    acc[2] += norm.getZ(i);
  }

  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    const acc = buckets.get(k);
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    pos.setXYZ(
      i,
      pos.getX(i) + (acc[0] / len) * thickness,
      pos.getY(i) + (acc[1] / len) * thickness,
      pos.getZ(i) + (acc[2] / len) * thickness
    );
  }
  pos.needsUpdate = true;
  geo.deleteAttribute('color');
  geo.deleteAttribute('uv');
  byThickness.set(key, geo);
  return geo;
}

// ONLY use on carts, shoppers, and goods — NEVER on shelves, floor, or ceiling.
export function addInkOutline(target, thickness = 0.03) {
  if (!target) return target;

  if (target.isMesh) {
    if (target.userData.isInkOutline || target.userData.noOutline) return target;
    for (const child of target.children) {
      if (child.userData.isInkOutline) return child;
    }
    const inflated = buildInflatedGeometry(target.geometry, thickness);
    const outline = new THREE.Mesh(inflated, getInkOutlineMaterial());
    outline.userData.isInkOutline = true;
    outline.name = `${target.name || 'mesh'}_outline`;
    target.add(outline);
    return outline;
  }

  if (target.isObject3D) {
    const meshes = [];
    target.traverse((obj) => {
      if (obj.isMesh && !obj.userData.isInkOutline && !obj.userData.noOutline) {
        meshes.push(obj);
      }
    });
    for (const mesh of meshes) {
      addInkOutline(mesh, thickness);
    }
  }
  return target;
}

export function createGroundShadow(width, length) {
  if (!sharedShadowGeo) {
    sharedShadowGeo = new THREE.CircleGeometry(0.5, 16);
    sharedShadowGeo.rotateX(-Math.PI * 0.5);
  }
  if (!sharedShadowMat) {
    sharedShadowMat = createMatteMaterial(HEX.ink, {
      unlit: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }
  const shadow = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
  shadow.scale.set(width, 1, length);
  shadow.position.y = 0.03;
  shadow.userData.noOutline = true;
  return shadow;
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
