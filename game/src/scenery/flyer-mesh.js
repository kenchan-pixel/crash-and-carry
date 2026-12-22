// Collects flat coloured faces and printed label cells into ONE mesh, so a whole aisle costs one draw call.
// Faces are given by corners as the viewer reads them (bottom-left, bottom-right, top-right, top-left).

import * as THREE from 'three';
import { createFlatPrintMaterial } from '../halftone-print.js';

const WHITE_CELL = Object.freeze({ u0: 0.004, v0: 0.004, u1: 0.006, v1: 0.006 });
const inkCache = new Map();

function inkOf(hex) {
  let ink = inkCache.get(hex);
  if (!ink) {
    ink = new THREE.Color(hex);
    inkCache.set(hex, ink);
  }
  return ink;
}

// `sunLift` leans the shading normal of upright faces toward the skylights so shelf fronts print bright;
// Infinity prints every face in full sun whichever way it points.
export function createFlyerMesh({ sunLift = 0 } = {}) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const index = [];

  function corner(p, nx, ny, nz, u, v, ink) {
    positions.push(p[0], p[1], p[2]);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    colors.push(ink.r, ink.g, ink.b);
    return positions.length / 3 - 1;
  }

  // Works out the facing from the corners themselves: counter-clockwise as seen by the viewer.
  function litNormal(a, b, c) {
    if (sunLift === Infinity) return [0, 1, 0];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const acx = c[0] - a[0];
    const acy = c[1] - a[1];
    const acz = c[2] - a[2];
    const nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const size = Math.hypot(nx, ny, nz) || 1;
    ny = ny / size + sunLift * (1 - Math.abs(ny / size));
    const lit = Math.hypot(nx / size, ny, nz / size) || 1;
    return [nx / size / lit, ny / lit, nz / size / lit];
  }

  function tri(a, b, c, hex) {
    const [nx, ny, nz] = litNormal(a, b, c);
    const ink = inkOf(hex);
    for (const p of [a, b, c]) index.push(corner(p, nx, ny, nz, WHITE_CELL.u0, WHITE_CELL.v0, ink));
  }

  function quad(a, b, c, d, hex, cell = WHITE_CELL) {
    const [nx, ny, nz] = litNormal(a, b, c);
    const ink = inkOf(hex);
    const first = corner(a, nx, ny, nz, cell.u0, cell.v0, ink);
    corner(b, nx, ny, nz, cell.u1, cell.v0, ink);
    corner(c, nx, ny, nz, cell.u1, cell.v1, ink);
    corner(d, nx, ny, nz, cell.u0, cell.v1, ink);
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  // Fan with a planar label: `texel(point index)` returns the [u, v] of each rim point.
  function printedFan(centre, rim, hex, centreUv, rimUv) {
    const ink = inkOf(hex);
    const [nx, ny, nz] = litNormal(centre, rim[0], rim[1]);
    const hub = corner(centre, nx, ny, nz, centreUv[0], centreUv[1], ink);
    rim.forEach((p, i) => corner(p, nx, ny, nz, rimUv[i][0], rimUv[i][1], ink));
    for (let i = 0; i < rim.length; i++) index.push(hub, hub + 1 + i, hub + 1 + ((i + 1) % rim.length));
  }

  // Box in a local frame: { x, z, rightX, rightZ, outX, outZ }. `out` faces the viewer.
  function box(frame, [cx, cy, cz], [w, h, d], hex, frontCell) {
    const at = (x, y, z) => placeInFrame(frame, cx + (x * w) / 2, cy + (y * h) / 2, cz + (z * d) / 2);
    const p = [at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), at(-1, -1, -1), at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1)];
    quad(p[0], p[1], p[2], p[3], frontCell ? 0xffffff : hex, frontCell);
    quad(p[5], p[4], p[7], p[6], hex);
    quad(p[4], p[0], p[3], p[7], hex);
    quad(p[1], p[5], p[6], p[2], hex);
    quad(p[3], p[2], p[6], p[7], hex);
    quad(p[4], p[5], p[1], p[0], hex);
  }

  function toGeometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(index);
    geo.computeBoundingSphere();
    return geo;
  }

  // `centred` moves the mesh origin to its middle, so chunks of one aisle are drawn nearest first
  // and the shelf in front hides the one behind before it costs any ink.
  function toMesh(material, { castShadow = false, receiveShadow = false, centred = false } = {}) {
    const geometry = toGeometry();
    const mesh = new THREE.Mesh(geometry, material);
    if (centred) {
      mesh.position.copy(geometry.boundingSphere.center);
      geometry.translate(-mesh.position.x, -mesh.position.y, -mesh.position.z);
    }
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }

  return { tri, quad, printedFan, box, toMesh };
}

export function placeInFrame(frame, x, y, z) {
  return [frame.x + frame.rightX * x + frame.outX * z, y, frame.z + frame.rightZ * x + frame.outZ * z];
}

// Frame standing on the lap at distance s, its front facing the oncoming shoppers.
export function frameFacingShoppers(spline, s, lateral = 0) {
  const f = spline.pointAt(s, lateral);
  return { x: f.x, z: f.z, rightX: f.rightX, rightZ: f.rightZ, outX: -f.fwdX, outZ: -f.fwdZ };
}

// Frame standing `out` metres beyond the road edge, its front facing across the aisle.
export function frameFacingAisle(spline, s, side, out) {
  const f = spline.sampleAtS(s);
  const reach = side * (f.halfWidth + out);
  return {
    x: f.x + f.rightX * reach,
    z: f.z + f.rightZ * reach,
    rightX: -side * f.fwdX,
    rightZ: -side * f.fwdZ,
    outX: -side * f.rightX,
    outZ: -side * f.rightZ,
  };
}

// For parts modelled at the origin and placed by their parent group.
export const LOCAL_FRAME = Object.freeze({ x: 0, z: 0, rightX: 1, rightZ: 0, outX: 0, outZ: 1 });

export function createFlyerMaterial(map = null, options = {}) {
  return createFlatPrintMaterial({ color: 0xffffff, vertexColors: true, map, shadowSide: THREE.DoubleSide, ...options });
}
