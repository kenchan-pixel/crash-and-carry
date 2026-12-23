// The eight supermarket goods as chunky toys. Each stands on y = 0 and shows its best side to +Z.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { ball, bentTube, block, flatCutout, mergePainted, painted, pill, roundedBox, tube, wireBetween } from './toy-shapes.js';

const FACING_FRONT = [Math.PI / 2, 0, 0];
const SIDEWAYS = [0, 0, Math.PI / 2];

// Resting footprint and height used for stacking (width, height, depth).
export const GOOD_SIZES = Object.freeze({
  tv: [0.86, 0.7, 0.6],
  watermelon: [0.78, 0.66, 0.74],
  soda: [0.72, 0.62, 0.5],
  oil: [0.48, 0.78, 0.36],
  tp: [0.56, 0.54, 0.46],
  turkey: [0.84, 0.56, 0.62],
  flour: [0.56, 0.7, 0.4],
  vacuum: [0.84, 0.66, 0.6],
});

// A set with a cheerful test-card face
function television() {
  const parts = [
    painted(roundedBox(0.86, 0.62, 0.52, 0.09), HEX.wood, [0, 0.38, -0.03]),
    painted(roundedBox(0.8, 0.56, 0.1, 0.06), HEX.paper, [0, 0.38, 0.24], { ink: 0.5 }),
    painted(roundedBox(0.56, 0.46, 0.1, 0.1), HEX.teal, [-0.09, 0.38, 0.27], { ink: 0.7 }),
    painted(tube(0.06, 0.06, 0.07, 10), HEX.tomato, [0.3, 0.5, 0.3], { turn: FACING_FRONT, ink: 0.4 }),
    painted(tube(0.06, 0.06, 0.07, 10), HEX.mustard, [0.3, 0.33, 0.3], { turn: FACING_FRONT, ink: 0.4 }),
    painted(wireBetween([0, 0.66, -0.05], [-0.3, 1.08, -0.05], 0.022), HEX.ink),
    painted(wireBetween([0, 0.66, -0.05], [0.3, 1.08, -0.05], 0.022), HEX.ink),
    painted(ball(0.065, 7), HEX.tomato, [-0.31, 1.1, -0.05], { ink: 0.7 }),
    painted(ball(0.065, 7), HEX.tomato, [0.31, 1.1, -0.05], { ink: 0.7 }),
    painted(tube(0.12, 0.18, 0.08, 10), HEX.ink, [0, 0.71, -0.05], { ink: 0.4 }),
  ];
  for (const x of [-0.26, 0.26]) parts.push(painted(tube(0.05, 0.035, 0.12, 6), HEX.ink, [x, 0.05, 0]));
  for (const x of [-0.2, 0.02]) {
    parts.push(
      painted(tube(0.085, 0.085, 0.03, 12), HEX.paper, [x, 0.45, 0.32], { turn: FACING_FRONT, ink: 0 }),
      painted(tube(0.04, 0.04, 0.045, 8), HEX.ink, [x, 0.45, 0.32], { turn: FACING_FRONT, ink: 0 })
    );
  }
  [HEX.tomato, HEX.mustard, HEX.paper, HEX.orange].forEach((hex, i) =>
    parts.push(painted(block(0.1, 0.1, 0.03), hex, [-0.24 + i * 0.1, 0.25, 0.325], { ink: 0 }))
  );
  return parts;
}

// Whole melon with a cut face, so the red flesh shows even from far away
function watermelon() {
  const at = [0, 0.33, 0];
  const size = [1.1, 0.94, 1];
  const parts = [painted(ball(0.35, 14), HEX.avocado, at, { size })];
  for (let i = 0; i < 7; i++) {
    const stripe = new THREE.SphereGeometry(0.357, 2, 9, (i / 7) * Math.PI * 2, 0.34);
    parts.push(painted(stripe, HEX.ink, at, { size, ink: 0 }));
  }
  const cut = [Math.PI / 2 - 0.35, 0, 0];
  parts.push(
    painted(tube(0.27, 0.27, 0.05, 16), HEX.paper, [0.02, 0.39, 0.3], { turn: cut, ink: 0.6 }),
    painted(tube(0.22, 0.22, 0.07, 16), HEX.tomato, [0.02, 0.394, 0.312], { turn: cut, ink: 0 })
  );
  for (const [x, y] of [[-0.09, 0.05], [0.09, 0.05], [0, -0.06], [0, 0.13], [-0.1, -0.08], [0.1, -0.08]]) {
    parts.push(painted(ball(0.024, 6), HEX.ink, [0.02 + x, 0.406 + y * 0.94, 0.345 - y * 0.34], { ink: 0 }));
  }
  return parts;
}

function sodaPack() {
  const parts = [
    painted(roundedBox(0.74, 0.36, 0.5, 0.05), HEX.tomato, [0, 0.18, 0]),
    painted(roundedBox(0.76, 0.12, 0.52, 0.03), HEX.paper, [0, 0.19, 0], { ink: 0.2 }),
    painted(bentTube([[-0.3, 0.34, 0], [-0.22, 0.62, 0], [0.22, 0.62, 0], [0.3, 0.34, 0]], 0.04, { segments: 10, sides: 6 }), HEX.tomato),
  ];
  for (const x of [-0.24, 0, 0.24]) {
    for (const z of [-0.13, 0.13]) {
      parts.push(
        painted(tube(0.045, 0.1, 0.26, 7), HEX.avocado, [x, 0.46, z]),
        painted(tube(0.065, 0.065, 0.07, 6), HEX.mustard, [x, 0.61, z])
      );
    }
  }
  return parts;
}

const DROP = [[0, 0.15], [0.07, 0.02], [0.085, -0.05], [0.055, -0.11], [0, -0.13], [-0.055, -0.11], [-0.085, -0.05], [-0.07, 0.02]];

function oilBottle() {
  return [
    painted(roundedBox(0.46, 0.52, 0.34, 0.12, 2), HEX.mustard, [0, 0.27, 0]),
    painted(tube(0.08, 0.2, 0.2, 10), HEX.mustard, [-0.04, 0.58, 0]),
    painted(tube(0.1, 0.1, 0.13, 10), HEX.tomato, [-0.04, 0.73, 0]),
    painted(bentTube([[0.12, 0.62, 0], [0.31, 0.58, 0], [0.33, 0.36, 0], [0.2, 0.28, 0]], 0.045, { segments: 10, sides: 6 }), HEX.mustard),
    painted(roundedBox(0.36, 0.34, 0.37, 0.04), HEX.paper, [0, 0.25, 0], { ink: 0.3 }),
    painted(flatCutout(DROP, 0.41), HEX.tomato, [0, 0.25, 0], { ink: 0 }),
  ];
}

function toiletRoll() {
  return [
    painted(tube(0.27, 0.27, 0.42, 16), HEX.paper, [0, 0.27, 0], { turn: FACING_FRONT }),
    painted(tube(0.275, 0.275, 0.08, 16), HEX.teal, [0, 0.27, 0.06], { turn: FACING_FRONT, ink: 0 }),
    painted(tube(0.12, 0.12, 0.44, 12), HEX.teal, [0, 0.27, 0], { turn: FACING_FRONT, ink: 0.3 }),
    painted(tube(0.075, 0.075, 0.46, 10), HEX.ink, [0, 0.27, 0], { turn: FACING_FRONT, ink: 0 }),
    painted(roundedBox(0.04, 0.34, 0.4, 0.015), HEX.paper, [0.28, 0.14, 0], { turn: [0, 0, 0.12] }),
    painted(roundedBox(0.2, 0.035, 0.4, 0.015), HEX.paper, [0.36, 0.02, 0]),
  ];
}

function frozenTurkey() {
  const parts = [
    painted(roundedBox(0.92, 0.1, 0.64, 0.05), HEX.teal, [0, 0.05, 0]),
    painted(ball(0.3, 14), HEX.frostGlow, [-0.02, 0.3, 0], { size: [1.15, 0.82, 0.92] }),
    painted(ball(0.23, 10), HEX.paper, [-0.04, 0.44, 0.02], { size: [1.2, 0.5, 0.9], ink: 0.3 }),
    painted(roundedBox(0.09, 0.53, 0.6, 0.04), HEX.tomato, [-0.05, 0.29, 0], { ink: 0.3 }),
  ];
  for (const z of [-0.17, 0.17]) {
    parts.push(
      painted(pill(0.1, 0.2, 8), HEX.frostGlow, [0.3, 0.36, z], { turn: [0, 0, -0.9] }),
      painted(tube(0.045, 0.045, 0.2, 6), HEX.paper, [0.44, 0.47, z], { turn: [0, 0, -0.9] }),
      painted(ball(0.085, 8), HEX.paper, [0.52, 0.54, z])
    );
  }
  return parts;
}

function flourSack() {
  return [
    painted(roundedBox(0.56, 0.54, 0.38, 0.14, 2), HEX.paper, [0, 0.27, 0]),
    painted(tube(0.12, 0.2, 0.1, 10), HEX.paper, [0, 0.56, 0]),
    painted(tube(0.13, 0.13, 0.06, 10), HEX.tomato, [0, 0.61, 0]),
    painted(tube(0.22, 0.1, 0.13, 8), HEX.paper, [0, 0.69, 0]),
    painted(tube(0.18, 0.18, 0.41, 14), HEX.tomato, [0, 0.28, 0], { turn: FACING_FRONT, ink: 0.3 }),
    painted(block(0.045, 0.24, 0.43), HEX.mustard, [0, 0.28, 0], { ink: 0 }),
    // An ear of wheat on both faces of the label
    ...[0.2, 0.27, 0.34].flatMap((y) =>
      [-1, 1].map((side) => painted(block(0.1, 0.04, 0.43), HEX.mustard, [side * 0.05, y, 0], { ink: 0, turn: [0, 0, side * 0.7] }))
    ),
  ];
}

// A round 1970s cylinder cleaner with its hose arched over like a swan's neck
function vacuumCleaner() {
  const body = [-0.12, 0.36, 0];
  const parts = [
    painted(ball(0.31, 14), HEX.rivalPurple, body, { size: [1.12, 0.9, 0.98] }),
    painted(tube(0.35, 0.35, 0.1, 16), HEX.mustard, body, { size: [1.03, 1, 0.9], ink: 0.4 }),
    painted(tube(0.13, 0.13, 0.06, 12), HEX.paper, [-0.12, 0.4, 0.28], { turn: FACING_FRONT, ink: 0.5 }),
    painted(tube(0.06, 0.06, 0.08, 8), HEX.tomato, [-0.12, 0.4, 0.29], { turn: FACING_FRONT, ink: 0 }),
    painted(bentTube([[-0.3, 0.6, 0], [-0.26, 0.76, 0], [-0.02, 0.76, 0], [0.02, 0.6, 0]], 0.035, { segments: 8, sides: 6 }), HEX.ink),
    painted(bentTube([[0.14, 0.42, 0], [0.3, 0.62, 0], [0.36, 0.98, 0], [0.55, 0.98, 0], [0.58, 0.5, 0], [0.6, 0.12, 0]], 0.06, { segments: 20, sides: 7 }), HEX.paper),
    painted(roundedBox(0.3, 0.13, 0.56, 0.05), HEX.tomato, [0.6, 0.07, 0]),
  ];
  for (const [x, y, lean] of [[0.31, 0.68, 0.15], [0.35, 0.84, 0.1], [0.58, 0.82, 0], [0.585, 0.66, 0], [0.59, 0.5, 0]]) {
    parts.push(painted(tube(0.07, 0.07, 0.045, 8), HEX.ink, [x, y, 0], { turn: [0, 0, -lean], ink: 0 }));
  }
  for (const z of [-0.24, 0.24]) parts.push(painted(tube(0.12, 0.12, 0.09, 10), HEX.ink, [-0.26, 0.12, z], { turn: FACING_FRONT }));
  return parts;
}

const RECIPES = { tv: television, watermelon, soda: sodaPack, oil: oilBottle, tp: toiletRoll, turkey: frozenTurkey, flour: flourSack, vacuum: vacuumCleaner };

// Golden goods keep their brown linework but everything else is gold, picked out in paper and orange.
const GILDED = { [HEX.ink]: HEX.ink, [HEX.paper]: HEX.paper, [HEX.tomato]: HEX.orangeMuted, [HEX.teal]: HEX.paper };

export function buildGoodGeometry(goodId, golden) {
  const parts = RECIPES[goodId]();
  if (golden) for (const part of parts) part.colorHex = GILDED[part.colorHex] ?? HEX.gold;
  return mergePainted(parts);
}

export function buildTvBrackets() {
  return mergePainted([-0.3, 0.3].map((x) => painted(tube(0.05, 0.05, 0.6, 6), HEX.mustard, [x, 0.12, -0.45], { turn: FACING_FRONT })));
}

// Three curved arrows on the floor, whirling inwards around a cart whose vacuum is running
export function buildSuctionWhirl() {
  const parts = [];
  for (let arm = 0; arm < 3; arm++) {
    const start = (arm / 3) * Math.PI * 2;
    const at = (t) => [Math.cos(start + t * 1.7) * (4.7 - t * 2.4), 0.12, Math.sin(start + t * 1.7) * (4.7 - t * 2.4)];
    const [x, y, z] = at(1);
    const [nearX, , nearZ] = at(0.94);
    parts.push(
      painted(bentTube([0, 0.25, 0.5, 0.75, 1].map(at), 0.13, { segments: 16, sides: 5 }), arm === 0 ? HEX.mustard : HEX.paper),
      painted(tube(0, 0.34, 0.75, 10), arm === 0 ? HEX.mustard : HEX.paper, [x, y, z], {
        turn: [Math.PI / 2, Math.atan2(x - nearX, z - nearZ), 0, 'YXZ'],
      })
    );
  }
  return mergePainted(parts);
}

// Loops of paper as high as a basket, thrown up by the roll that bounces along in front of them
export function buildPaperTrail() {
  const parts = [];
  const sheets = 13;
  const at = (i) => [Math.sin(i * 0.9) * 0.45, 0.12 + (0.5 + 0.5 * Math.sin(i * 1.15)) * 1.05, -3.1 + i * 0.4];
  for (let i = 0; i < sheets; i++) {
    const [x, y, z] = at(i);
    const [nextX, nextY, nextZ] = at(i + 1);
    const long = Math.hypot(nextX - x, nextY - y, nextZ - z);
    const turn = [-Math.atan2(nextY - y, nextZ - z), Math.atan2(nextX - x, nextZ - z), 0];
    const middle = [(x + nextX) / 2, (y + nextY) / 2, (z + nextZ) / 2];
    parts.push(painted(roundedBox(0.62, 0.05, long + 0.06, 0.02), HEX.paper, middle, { turn }));
    if (i % 2) parts.push(painted(block(0.64, 0.065, 0.12), HEX.teal, middle, { turn, ink: 0 }));
  }
  parts.push(painted(tube(0.36, 0.36, 0.62, 14), HEX.paper, [0.1, 0.36, 2.3], { turn: SIDEWAYS }));
  parts.push(painted(tube(0.14, 0.14, 0.65, 10), HEX.teal, [0.1, 0.36, 2.3], { turn: SIDEWAYS, ink: 0 }));
  return mergePainted(parts);
}

export function buildFlourCloud() {
  const puffs = [[0, 0.95, 0, 1.15], [-1.05, 0.65, 0.5, 0.85], [1.1, 0.7, -0.4, 0.9], [0.3, 0.55, 1.05, 0.75], [-0.4, 0.6, -1.0, 0.8]];
  return mergePainted(puffs.map(([x, y, z, r]) => painted(ball(r, 12), HEX.paper, [x, y, z], { ink: 1.6 })));
}

// As wide as it catches carts. A light ring between two ink lines lifts it off the floor, whatever its colour.
export function buildOilPuddle() {
  const pool = (radius, hex, x, y, z, stretch) => painted(tube(radius, radius, 0.02, 22), hex, [x, y, z], { size: [1, 1, stretch], ink: 0 });
  const lobes = [[0, 0, 1.45, 0.88], [0.95, 0.4, 0.78, 0.88], [-1.0, -0.3, 0.72, 0.9], [0.15, -0.95, 0.6, 0.85], [-0.75, 0.85, 0.4, 0.9]];
  const layer = (grow, hex, y) => lobes.map(([x, z, r, s]) => pool(r + grow, hex, x, y, z, s));
  return mergePainted([
    ...layer(0.3, HEX.ink, 0.07),
    ...layer(0.21, HEX.paper, 0.08),
    ...layer(0.05, HEX.ink, 0.09),
    ...layer(-0.03, HEX.mustard, 0.1),
    pool(0.62, HEX.paper, -0.4, 0.11, -0.45, 0.32),
    pool(0.2, HEX.paper, 0.5, 0.11, -0.55, 0.6),
    pool(0.5, HEX.orangeMuted, 0.45, 0.11, 0.5, 0.4),
  ]);
}
