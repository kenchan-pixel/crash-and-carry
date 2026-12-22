// Everything flat underfoot: the hall lino, the cream checker of the driven aisle, its painted border,
// chunky two-tone kerbs that follow the bend, and floor arrows pointing the way round.

import * as THREE from 'three';
import { bendAt, distanceToExpressLane, traceAisleEdge } from './aisle-edges.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { css, paintTexture } from './sign-painter.js';

const TILE = 2;
const KERB_BLOCK = 2.4;
const KERB_PROFILE = [[0.02, 0.02], [0.3, 0.3], [1, 0.3], [1.12, 0]];
const ARROW_SPACING = 34;

function paintChecker(tiles) {
  return paintTexture(512, 512, (ctx) => {
    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = i >> 1;
      ctx.fillStyle = css(tiles[(col + row) % 2]);
      ctx.fillRect(col * 256, row * 256, 256, 256);
    }
  }, { repeat: true, anisotropy: 16 });
}

function paintLino(hex) {
  return paintTexture(256, 256, (ctx) => {
    ctx.fillStyle = css(hex);
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255, 243, 220, 0.13)';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
  }, { repeat: true, anisotropy: 16 });
}

export function buildHallFloor(bounds, hex) {
  const map = paintLino(hex);
  map.repeat.set(bounds.width / 8, bounds.depth / 8);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(bounds.width, bounds.depth).rotateX(-Math.PI / 2),
    createFlatPrintMaterial({ color: 0xffffff, map })
  );
  floor.position.set(bounds.x, -0.01, bounds.z);
  floor.receiveShadow = true;
  return floor;
}

export function buildDrivenAisle(spline, tiles) {
  const { samples } = spline;
  const positions = [];
  const uvs = [];
  const index = [];
  samples.forEach((f, i) => {
    for (const side of [-1, 1]) {
      const x = f.x + f.rightX * side * (f.halfWidth + 0.1);
      const z = f.z + f.rightZ * side * (f.halfWidth + 0.1);
      positions.push(x, 0.015, z);
      uvs.push(x / (TILE * 2), z / (TILE * 2));
    }
    const a = i * 2;
    const b = ((i + 1) % samples.length) * 2;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(index);
  const aisle = new THREE.Mesh(geo, createFlatPrintMaterial({ color: 0xffffff, map: paintChecker(tiles), side: THREE.DoubleSide }));
  aisle.receiveShadow = true;
  return aisle;
}

function addFloorArrow(mesh, spline, s, hex) {
  const at = (ds, lateral) => {
    const p = spline.pointAt(s + ds, lateral);
    return [p.x, 0.035, p.z];
  };
  for (const ahead of [0, 2.1]) {
    mesh.quad(at(ahead, -1.7), at(ahead + 1.5, 0), at(ahead + 2.7, 0), at(ahead + 1.2, -1.7), hex);
    mesh.quad(at(ahead + 1.5, 0), at(ahead, 1.7), at(ahead + 1.2, 1.7), at(ahead + 2.7, 0), hex);
  }
}

export function buildKerbsAndPaint(circuit, theme) {
  const { spline, totalLength } = circuit;
  const kerbs = createFlyerMesh({ sunLift: 1.5 });
  const paint = createFlyerMesh();
  const blocks = Math.round(totalLength / KERB_BLOCK / 2) * 2;
  const count = blocks * 2;
  const laneGap = circuit.expressLane ? circuit.expressLane.halfWidth + 0.6 : 0;

  for (const side of [-1, 1]) {
    const rails = KERB_PROFILE.map(([out]) => traceAisleEdge(circuit, side, out, count, laneGap));
    const line = [-0.72, -0.34].map((out) => traceAisleEdge(circuit, side, out, count, laneGap));
    const p = (rail, k, y) => [rail[k].x, y, rail[k].z];
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      // Left and right rims run in opposite directions so both face the shopper.
      const [l, r] = side > 0 ? [j, i] : [i, j];
      if (line[0][i].clear && line[0][j].clear) {
        paint.quad(p(line[0], l, 0.03), p(line[0], r, 0.03), p(line[1], r, 0.03), p(line[1], l, 0.03), theme.edgeLine);
      }
      const hex = theme.kerb[Math.floor(i / 2) % 2];
      for (let k = 0; k < rails.length - 1; k++) {
        const [near, far] = [rails[k], rails[k + 1]];
        if (![near[i], near[j], far[i], far[j]].every((point) => point.clear)) continue;
        const [y0, y1] = [KERB_PROFILE[k][1], KERB_PROFILE[k + 1][1]];
        kerbs.quad(p(near, l, y0), p(near, r, y0), p(far, r, y1), p(far, l, y1), hex);
      }
    }
  }

  const arrows = Math.floor(totalLength / ARROW_SPACING);
  for (let i = 1; i < arrows; i++) {
    const s = (i / arrows) * totalLength;
    const f = spline.sampleAtS(s);
    if (Math.abs(bendAt(spline, s)) < 1 / 45 && distanceToExpressLane(circuit, f.x, f.z) > 7) addFloorArrow(paint, spline, s, theme.edgeLine);
  }

  const group = new THREE.Group();
  const material = createFlyerMaterial();
  group.add(kerbs.toMesh(material, { castShadow: true, receiveShadow: true }), paint.toMesh(material, { receiveShadow: true }));
  return group;
}
