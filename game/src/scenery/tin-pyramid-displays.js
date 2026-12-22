// Free-standing pyramids of tins that fill the open hall between aisles.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { distanceToExpressLane } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh, placeInFrame } from './flyer-mesh.js';
import { css, paintBurst, paintTexture, paintWord } from './sign-painter.js';

const GRID = 21;
const CLEARANCE = 6.5;
const TIN = { r: 0.36, h: 0.82 };
const LAYERS = [4, 3, 2, 1];
const TIN_INKS = [[HEX.tomato, HEX.paper], [HEX.orange, HEX.mustard], [HEX.teal, HEX.paper], [HEX.mustard, HEX.tomato]];
const PLAIN = { u0: 0.02, u1: 0.03, v0: 0.02, v1: 0.03 };

function paintPriceCard() {
  return paintTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    paintBurst(ctx, 128, 128, 112, 84, 14, HEX.gold);
    paintWord(ctx, '4/$1', 128, 128, 66, HEX.tomato, 150);
    ctx.fillStyle = css(HEX.tomato);
    ctx.fillRect(20, 6, 236, 12);
    ctx.fillRect(20, 238, 236, 12);
  });
}

// A six-sided tin: label colour with a printed stripe around the middle.
function addTin(mesh, x, y, z, [ink, stripe]) {
  const rim = Array.from({ length: 6 }, (_, i) => {
    const a = (-i / 6) * Math.PI * 2;
    return [x + Math.cos(a) * TIN.r, z + Math.sin(a) * TIN.r];
  });
  const bands = [[0, 0.3, ink], [0.3, 0.62, stripe], [0.62, 1, ink]];
  rim.forEach(([ax, az], i) => {
    const [bx, bz] = rim[(i + 1) % 6];
    for (const [from, to, hex] of bands) {
      mesh.quad([ax, y + from * TIN.h, az], [bx, y + from * TIN.h, bz], [bx, y + to * TIN.h, bz], [ax, y + to * TIN.h, az], hex, PLAIN);
    }
    mesh.tri([ax, y + TIN.h, az], [bx, y + TIN.h, bz], [x, y + TIN.h, z], HEX.paperLight);
  });
}

// `cores` holds the plinth and plain blocks behind the tins: they cast the shadow for the whole stack.
function addPyramid(mesh, cores, spot, inks) {
  const frame = { ...spot, rightX: 1, rightZ: 0, outX: 0, outZ: 1 };
  cores.box(frame, [0, 0.3, 0], [3.5, 0.6, 3.5], HEX.wood);
  cores.box(frame, [0, 0.62, 0], [3.7, 0.16, 3.7], HEX.paper);
  const pitch = TIN.r * 2.2;
  LAYERS.forEach((perSide, layer) => {
    const start = (-(perSide - 1) * pitch) / 2;
    const core = perSide * pitch - 0.3;
    cores.box(frame, [0, 0.7 + (layer + 0.48) * TIN.h, 0], [core, TIN.h * 0.94, core], inks[0]);
    for (let i = 0; i < perSide * perSide; i++) {
      const ix = i % perSide;
      const iz = Math.floor(i / perSide);
      const onRim = ix === 0 || iz === 0 || ix === perSide - 1 || iz === perSide - 1;
      if (onRim) addTin(mesh, spot.x + start + ix * pitch, 0.7 + layer * TIN.h, spot.z + start + iz * pitch, inks);
    }
  });
  mesh.box(frame, [0, 4.1, 0], [0.12, 0.8, 0.12], HEX.ink);
  for (const facing of [1, -1]) {
    const at = (x, y) => placeInFrame(frame, x * facing, 5.2 + y, 0.02 * facing);
    mesh.quad(at(-0.95, -0.95), at(0.95, -0.95), at(0.95, 0.95), at(-0.95, 0.95), 0xffffff, { u0: 0, u1: 1, v0: 0, v1: 1 });
  }
}

function hasRoom(circuit, x, z) {
  if (distanceToExpressLane(circuit, x, z) < 6.5) return false;
  return circuit.spline.samples.every((road) => Math.hypot(x - road.x, z - road.z) > road.halfWidth + CLEARANCE);
}

export function buildTinPyramids(circuit, bounds) {
  const mesh = createFlyerMesh({ sunLift: 2.6 });
  const cores = createFlyerMesh({ sunLift: 1.5 });
  const columns = Math.floor(bounds.width / GRID);
  const rows = Math.floor(bounds.depth / GRID);
  for (let i = 0; i < columns * rows; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = bounds.x + (col - (columns - 1) / 2) * GRID + (row % 2 ? GRID / 4 : -GRID / 4);
    const z = bounds.z + (row - (rows - 1) / 2) * GRID;
    if (hasRoom(circuit, x, z)) addPyramid(mesh, cores, { x, z }, TIN_INKS[(col + row * 3) % TIN_INKS.length]);
  }
  const group = new THREE.Group();
  group.add(mesh.toMesh(createFlyerMaterial(paintPriceCard())), cores.toMesh(createFlyerMaterial(), { castShadow: true }));
  return group;
}
