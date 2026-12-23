// Gondola shelving down both sides of the lap: smooth runs that follow the bend, crammed with groceries,
// colour-blocked by section, tall on the outside of bends and low on the inside so the road ahead shows.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { insideBendNear, traceAisleEdge } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { headerOf, labelOf, LABEL_COUNT, PAPER_STRIP, PRICE_STRIP, printGoodsSheet } from './goods-print-sheet.js';
import { SHELF_GOODS } from './shelf-goods.js';

const FRONT_GAP = 1.15;
const DEPTH = 1.35;
const SLIM_DEPTH = 0.5;
const BAY_LENGTH = 2.7;
const BAYS_PER_SECTION = 4;
const BAYS_PER_CHUNK = 15;
const PLINTH = 0.32;
const BOARD_PITCH = 0.84;
const HEADER = 0.62;
const EXPRESS_GAP = 4.3;
const HAIRPIN_REACH = 24;
const FRAME_SUN_LIFT = 1.6;
const GOODS_SUN_LIFT = 3.2;

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function boardsAt(spline, s, side) {
  const bend = insideBendNear(spline, s, side);
  // Round a hairpin the low camera swings across the inner shelf, so it stays low until the bend is well past.
  if (bend > 1 / 42 || insideBendNear(spline, s, side, HAIRPIN_REACH) > 1 / 26) return 2;
  return bend > 1 / 75 ? 3 : 4;
}

// Low gondolas have no header: their top is one more open board, so they stay easy to see over.
const topOf = (boards) => PLINTH + boards * BOARD_PITCH + (boards === 2 ? 0.06 : HEADER);

// A bay between two edge points, read left to right by a shopper standing on `face`'s side.
function createBay(near, far, boards, section, index) {
  const at = (u, v, y) => {
    const [x, z] = mix(mix(near[0], near[1], u), mix(far[0], far[1], u), v);
    return [x, y, z];
  };
  const width = Math.hypot(near[1][0] - near[0][0], near[1][1] - near[0][1]);
  const rightX = (near[1][0] - near[0][0]) / width;
  const rightZ = (near[1][1] - near[0][1]) / width;
  const depth = Math.hypot(far[0][0] - near[0][0], far[0][1] - near[0][1]);
  return { at, width, depth, rightX, rightZ, outX: -rightZ, outZ: rightX, boards, section, index };
}

function buildCarcass(frames, bay, topY, isFront) {
  const [ink] = bay.section;
  const back = 0.42;
  frames.quad(bay.at(0, 0, 0), bay.at(1, 0, 0), bay.at(1, 0, PLINTH), bay.at(0, 0, PLINTH), HEX.ink);
  frames.quad(bay.at(0, back, PLINTH), bay.at(1, back, PLINTH), bay.at(1, back, topY), bay.at(0, back, topY), HEX.wood);
  for (let b = 0; b < bay.boards; b++) {
    const y = PLINTH + b * BOARD_PITCH;
    frames.quad(bay.at(0, 0, y), bay.at(1, 0, y), bay.at(1, back, y), bay.at(0, back, y), ink);
  }
  if (isFront) frames.quad(bay.at(0, 0, topY), bay.at(1, 0, topY), bay.at(1, 1, topY), bay.at(0, 1, topY), ink);
}

function buildEndPanel(frames, bay, u, fromY, toY) {
  const [ink] = bay.section;
  const corners = [bay.at(u, 0, fromY), bay.at(u, 1, fromY), bay.at(u, 1, toY), bay.at(u, 0, toY)];
  if (u === 1) frames.quad(...corners, ink);
  else frames.quad(corners[1], corners[0], corners[3], corners[2], ink);
}

// Big printed packs down the end of a run, so neither a run's end nor a step down reads as a blank slab.
function hangEndPoster(goods, bay, u, fromY, toY) {
  const [, colourway, second] = bay.section;
  const size = Math.min(1.05, bay.depth - 0.12, toY - fromY - 0.45);
  if (size < 0.35) return;
  const [v0, v1] = [0.5 - size / bay.depth / 2, 0.5 + size / bay.depth / 2];
  const lift = (u === 1 ? 1 : -1) * 0.02;
  const at = (v, y) => bay.at(u + lift, u === 1 ? v : 1 - v, y);
  const poster = (y0, y1, cell) => goods.quad(at(v0, y0), at(v1, y0), at(v1, y1), at(v0, y1), 0xffffff, cell);
  const ticketPair = { ...PRICE_STRIP, u1: (PRICE_STRIP.u0 + PRICE_STRIP.u1) / 2 };
  let design = bay.index;
  for (let top = toY - 0.2; top - size > fromY; top -= size + 0.36, design++) {
    poster(top - size, top, labelOf(design % 2 === 0 ? colourway : second, design));
    if (top - size - 0.3 > fromY) poster(top - size - 0.26, top - size - 0.04, ticketPair);
  }
}

function stockBay(goods, bay, topY, isFront) {
  const [ink, colourway, second, word, kinds] = bay.section;
  const out = 0.03;
  const lip = (y0, y1, hex, cell, u0 = 0, u1 = 1, lift = out) =>
    goods.quad(bay.at(u0, -lift, y0), bay.at(u1, -lift, y0), bay.at(u1, -lift, y1), bay.at(u0, -lift, y1), hex, cell);

  for (let b = 0; b < bay.boards; b++) {
    const y = PLINTH + b * BOARD_PITCH;
    lip(y - 0.17, y + 0.05, 0xffffff, b % 2 === 0 ? PRICE_STRIP : PAPER_STRIP);
    const kind = SHELF_GOODS[kinds[b]];
    // Distant backs of gondolas get wide flat packs; only the aisle side carries modelled groceries.
    const pitch = isFront ? kind.w : 0.9;
    const count = Math.max(1, Math.floor((bay.width - 0.06) / pitch));
    const [sideHex] = bay.section;
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const blockColour = (Math.floor(bay.index / 2) + b) % 2 === 0 ? colourway : second;
      const label = labelOf(blockColour, (bay.index >> 1) * 3 + b * 5 + (bay.section[3].length % LABEL_COUNT));
      if (isFront) {
        const [x, , z] = bay.at(u, 0.2, 0);
        kind.place(goods, { x, z, rightX: bay.rightX, rightZ: bay.rightZ, outX: bay.outX, outZ: bay.outZ }, 0, y, label, sideHex);
      } else {
        const half = 0.42 / count;
        goods.quad(bay.at(u - half, 0.12, y), bay.at(u + half, 0.12, y), bay.at(u + half, 0.12, y + 0.62), bay.at(u - half, 0.12, y + 0.62), 0xffffff, label);
      }
    }
  }
  if (bay.boards === 2) {
    lip(topY - 0.17, topY + 0.05, 0xffffff, PRICE_STRIP);
  } else {
    // Section header: coloured fascia, with the word on every other bay.
    const headY = topY - HEADER + 0.05;
    lip(headY, topY + 0.03, ink);
    if (bay.index % 2 === 0) lip(headY + 0.09, topY - 0.06, 0xffffff, headerOf(word), 0.06, 0.94, out * 3);
  }
  // Uprights hide the joint between two straight bays on a bend.
  goods.quad(bay.at(-0.02, -out * 2, 0), bay.at(0.02, -out * 2, 0), bay.at(0.02, -out * 2, topY), bay.at(-0.02, -out * 2, topY), ink);
}

// Low gondolas on the inside of bends carry one more row on their open top, seen from all round.
function stockOpenTop(goods, bay, topY) {
  const [ink, colourway, second, , kinds] = bay.section;
  const kind = SHELF_GOODS[kinds[2]];
  const count = Math.floor((bay.width - 0.2) / kind.w);
  for (let i = 0; i < count; i++) {
    const [x, , z] = bay.at((i + 0.5) / count, 0.24, 0);
    const label = labelOf((bay.index >> 1) % 2 === 0 ? second : colourway, (bay.index >> 1) * 3 + 1);
    const { rightX, rightZ, outX, outZ } = bay;
    kind.place(goods, { x, z, rightX, rightZ, outX, outZ }, 0, topY, label, ink);
    kind.place(goods, { x, z, rightX: -rightX, rightZ: -rightZ, outX: -outX, outZ: -outZ }, 0, topY, label, ink);
  }
}

function buildSide(circuit, side, sections, isOpen, addBay) {
  const { spline, totalLength } = circuit;
  const count = Math.round(totalLength / BAY_LENGTH);
  const front = traceAisleEdge(circuit, side, FRONT_GAP, count, EXPRESS_GAP);
  const deep = traceAisleEdge(circuit, side, FRONT_GAP + DEPTH, count, EXPRESS_GAP);
  // Inside the tightest bends a full-depth back would fold over itself, so those bays go slim.
  const slim = traceAisleEdge(circuit, side, FRONT_GAP + SLIM_DEPTH, count, EXPRESS_GAP);
  const back = deep.map((point, i) => (point.clear ? point : slim[i]));
  const sectionOf = (i) => sections[Math.floor(i / BAYS_PER_SECTION) % sections.length];
  const stands = (i) => front[i].clear && back[i].clear && isOpen(front[i].s);
  const heightOf = (i) => {
    const j = ((i % count) + count) % count;
    return sectionOf(j) && stands(j) && stands((j + 1) % count) ? boardsAt(spline, front[j].s, side) : 0;
  };
  for (let i = 0; i < count; i++) {
    const boards = heightOf(i);
    if (!boards) continue;
    const j = (i + 1) % count;
    const p = (edge, k) => [edge[k].x, edge[k].z];
    // A shopper facing the right-hand shelf sees the lap run right to left, the left-hand shelf left to right.
    const [l, r] = side > 0 ? [j, i] : [i, j];
    const roadBay = createBay([p(front, l), p(front, r)], [p(back, l), p(back, r)], boards, sectionOf(i), i);
    const hallBay = createBay([p(back, r), p(back, l)], [p(front, r), p(front, l)], boards, sectionOf(i), i);
    addBay(roadBay, hallBay, { before: heightOf(i - 1), after: heightOf(i + 1), startsAtLeft: side < 0 }, i);
  }
}

export function buildAisleShelving(circuit, theme, isOpen) {
  const group = new THREE.Group();
  const frameMaterial = createFlyerMaterial();
  const goodsMaterial = createFlyerMaterial(printGoodsSheet());
  const chunks = new Map();

  for (const [side, sections] of [[-1, theme.shelves.left], [1, theme.shelves.right]]) {
    buildSide(circuit, side, sections, isOpen, (roadBay, hallBay, next, i) => {
      const key = Math.floor(i / BAYS_PER_CHUNK);
      if (!chunks.has(key)) chunks.set(key, { frames: createFlyerMesh({ sunLift: FRAME_SUN_LIFT }), goods: createFlyerMesh({ sunLift: GOODS_SUN_LIFT }) });
      const { frames, goods } = chunks.get(key);
      const topY = topOf(roadBay.boards);
      buildCarcass(frames, roadBay, topY, true);
      buildCarcass(frames, hallBay, topY, false);
      stockBay(goods, roadBay, topY, true);
      stockBay(goods, hallBay, topY, false);
      if (roadBay.boards === 2) for (const bay of [roadBay, hallBay]) stockOpenTop(goods, bay, topY);
      const [startU, endU] = next.startsAtLeft ? [0, 1] : [1, 0];
      for (const [neighbour, u] of [[next.before, startU], [next.after, endU]]) {
        if (neighbour >= roadBay.boards) continue;
        const fromY = neighbour ? topOf(neighbour) : 0;
        buildEndPanel(frames, roadBay, u, fromY, topY);
        hangEndPoster(goods, roadBay, u, fromY, topY);
      }
    });
  }
  for (const { frames, goods } of chunks.values()) {
    group.add(frames.toMesh(frameMaterial, { castShadow: true, centred: true }), goods.toMesh(goodsMaterial, { centred: true }));
  }
  return group;
}
