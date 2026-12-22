// Chunky groceries for the shelf rows. Each packs only the faces a shopper can see from the aisle.
// A frame's local x runs along the shelf, y is up, z points out toward the shopper.

import { HEX } from '../tuning.js';
import { placeInFrame } from './flyer-mesh.js';
import { BREAD_BAG, MELON_SKIN } from './goods-print-sheet.js';

const sliceCell = (cell, from, to) => ({
  u0: cell.u0 + (cell.u1 - cell.u0) * from,
  u1: cell.u0 + (cell.u1 - cell.u0) * to,
  v0: cell.v0,
  v1: cell.v1,
});

function roundWall(mesh, frame, x, y, z, r0, r1, h, facets, hex, cell) {
  for (let i = 0; i < facets; i++) {
    const a = Math.PI * (1 - i / facets);
    const b = Math.PI * (1 - (i + 1) / facets);
    mesh.quad(
      placeInFrame(frame, x + Math.cos(a) * r0, y, z + Math.sin(a) * r0),
      placeInFrame(frame, x + Math.cos(b) * r0, y, z + Math.sin(b) * r0),
      placeInFrame(frame, x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1),
      placeInFrame(frame, x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1),
      hex,
      cell && sliceCell(cell, i / facets, (i + 1) / facets)
    );
  }
}

// `facets` matches the round wall below it, so lid and wall share their corners.
function roundLid(mesh, frame, x, y, z, r, facets, hex) {
  const rim = Array.from({ length: facets * 2 }, (_, i) => {
    const a = (-i * Math.PI) / facets;
    return placeInFrame(frame, x + Math.cos(a) * r, y, z + Math.sin(a) * r);
  });
  for (let i = 1; i < rim.length - 1; i++) mesh.tri(rim[0], rim[i], rim[i + 1], hex);
}

function carton(mesh, frame, x, y, w, h, label, sideHex) {
  const d = 0.3;
  const p = (sx, sy, sz) => placeInFrame(frame, x + (sx * w) / 2, y + sy * h, sz * d);
  mesh.quad(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), 0xffffff, label);
  mesh.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), HEX.paper);
  mesh.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), sideHex);
  mesh.quad(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), sideHex);
}

// Every kind: { w: pitch along the shelf, place(mesh, frame, x, y, label, sideHex) }
export const SHELF_GOODS = Object.freeze({
  cereal: { w: 0.56, place: (m, f, x, y, label, side) => carton(m, f, x, y, 0.5, 0.64, label, side) },
  detergent: {
    w: 0.7,
    place(m, f, x, y, label, side) {
      carton(m, f, x, y, 0.62, 0.5, label, side);
      m.box(f, [x, y + 0.56, 0], [0.34, 0.12, 0.2], HEX.paper);
    },
  },
  tin: {
    w: 0.46,
    place(m, f, x, y, label) {
      roundWall(m, f, x, y, 0.05, 0.21, 0.21, 0.5, 4, 0xffffff, label);
      roundLid(m, f, x, y + 0.5, 0.05, 0.21, 4, HEX.paperLight);
    },
  },
  bottle: {
    w: 0.4,
    place(m, f, x, y, label, side) {
      roundWall(m, f, x, y, 0.05, 0.17, 0.17, 0.36, 3, 0xffffff, label);
      roundWall(m, f, x, y + 0.36, 0.05, 0.17, 0.06, 0.14, 3, side);
      roundWall(m, f, x, y + 0.5, 0.05, 0.075, 0.075, 0.12, 2, HEX.paper);
    },
  },
  jar: {
    w: 0.52,
    place(m, f, x, y, label) {
      roundWall(m, f, x, y, 0.05, 0.23, 0.23, 0.4, 4, 0xffffff, label);
      roundWall(m, f, x, y + 0.4, 0.05, 0.2, 0.2, 0.13, 4, HEX.mustard);
      roundLid(m, f, x, y + 0.53, 0.05, 0.2, 4, HEX.gold);
    },
  },
  melon: {
    w: 0.68,
    place(m, f, x, y) {
      roundWall(m, f, x, y, 0.02, 0.16, 0.32, 0.17, 4, 0xffffff, MELON_SKIN);
      roundWall(m, f, x, y + 0.17, 0.02, 0.32, 0.29, 0.2, 4, 0xffffff, MELON_SKIN);
      roundWall(m, f, x, y + 0.37, 0.02, 0.29, 0.1, 0.17, 4, 0xffffff, MELON_SKIN);
    },
  },
  bread: {
    w: 0.72,
    place(m, f, x, y) {
      m.box(f, [x, y + 0.19, 0.02], [0.64, 0.38, 0.4], HEX.floorB, BREAD_BAG);
      m.box(f, [x, y + 0.42, 0], [0.56, 0.12, 0.3], HEX.orangeMuted);
    },
  },
});
