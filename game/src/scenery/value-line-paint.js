// The look of the VALUE LINE: an orange runner on the floor with a notched tail and an arrow point, printed with its
// name, price bursts and arrows the way you drive, and a flag over the shelf beside it, to be read from far
// down the aisle. All of it is one mesh for the whole circuit.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { VALUE_LINE, valueLinesOf } from '../value-line.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingShoppers } from './flyer-mesh.js';
import { cellOf, css, paintBurst, paintTexture, paintWord } from './sign-painter.js';

const { halfWidth: HALF } = VALUE_LINE;
// Above the tiles and below the stars under the goods, which must stay on top
const RIM_Y = 0.021;
const PRINT_Y = 0.028;
const RIM = 0.24;
const NOSE = 1.7; // metres the tail is notched and the end pointed
const PIECE = 1.1;
// Clear of the tallest cart and of the camera behind it
const FLAG = { w: 3.8, h: 1.9, y: 5, into: 2.7, post: 0.95, beforeGoods: 4 };

const SHEET = [1024, 1536];
const TALL = 2;
const PANELS = {
  name: { cell: cellOf(...SHEET, 0, 0, 512, 1024), metres: 8.6 },
  price: { cell: cellOf(...SHEET, 512, 0, 512, 512), metres: 3.8 },
  arrow: { cell: cellOf(...SHEET, 512, 512, 512, 512), metres: 2.8 },
};
const FLAG_PRINT = cellOf(...SHEET, 0, 1024, 1024, 512);
const PRINT = ['arrow', 'name', 'price', 'arrow', 'price']; // from the tail on, as far as there is room

function paintPanels() {
  return paintTexture(...SHEET, (ctx, w, h) => {
    ctx.fillStyle = css(HEX.orange);
    ctx.fillRect(0, 0, w, h);
    // Letters twice as tall as they are wide, so that a low eye sees them upright
    ctx.save();
    ctx.scale(1, TALL);
    paintWord(ctx, 'VALUE', 256, 258 / TALL, 300, HEX.ink, 484);
    paintWord(ctx, 'LINE', 256, 758 / TALL, 300, HEX.ink, 484);
    ctx.restore();
    paintBurst(ctx, 768, 256, 240, 178, 14, HEX.paper);
    paintWord(ctx, '$', 768, 256, 330, HEX.ink, 300);
    ctx.fillStyle = css(HEX.paper);
    ctx.beginPath();
    for (const [x, y] of [[768, 545], [988, 765], [988, 975], [768, 755], [548, 975], [548, 765]]) ctx.lineTo(x, y);
    ctx.fill();
    ctx.strokeStyle = css(HEX.paper);
    ctx.lineWidth = 20;
    ctx.strokeRect(24, 1048, w - 48, 464);
    paintWord(ctx, 'VALUE', 340, 1180, 190, HEX.paper, 540);
    paintWord(ctx, 'LINE', 340, 1378, 190, HEX.paper, 540);
    paintBurst(ctx, 806, 1280, 178, 132, 14, HEX.paper);
    paintWord(ctx, '$', 806, 1280, 240, HEX.ink, 220);
    // The flyer mesh takes the paper under its plain inks from this corner
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, h - 10, 10, 10);
  });
}

const partOf = ({ u0, u1, v0, v1 }, from, to) => ({ u0, u1, v0: v0 + (v1 - v0) * from, v1: v0 + (v1 - v0) * to });

// Along the strip in pieces short enough to follow the bend.
function layBand(mesh, at, half, from, to, y, hex, cell) {
  const pieces = Math.ceil((to - from) / PIECE);
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [i / pieces, (i + 1) / pieces];
    const [near, far] = [from + (to - from) * a, from + (to - from) * b];
    mesh.quad(at(near, -half, y), at(near, half, y), at(far, half, y), at(far, -half, y), hex, cell && partOf(cell, a, b));
  }
}

function layShape(mesh, at, { half, tail, point, y, hex }) {
  mesh.tri(at(tail, -half, y), at(tail + NOSE, 0, y), at(tail + NOSE, -half, y), hex);
  mesh.tri(at(tail, half, y), at(tail + NOSE, half, y), at(tail + NOSE, 0, y), hex);
  mesh.tri(at(point - NOSE, -half, y), at(point - NOSE, half, y), at(point, 0, y), hex);
  layBand(mesh, at, half, tail + NOSE, point - NOSE, y, hex);
}

function layStrip(mesh, spline, { startS, length, lateral }) {
  const at = (along, side, y) => {
    const { x, z } = spline.pointAt(startS + along, lateral + side);
    return [x, y, z];
  };
  // The rim keeps its width along the slanted ends as well
  const slant = RIM * (Math.hypot(NOSE, HALF) - NOSE) / HALF;
  layShape(mesh, at, { half: HALF + RIM, tail: -slant - RIM, point: length + RIM + slant, y: RIM_Y, hex: HEX.ink });
  layShape(mesh, at, { half: HALF, tail: 0, point: length, y: PRINT_Y, hex: HEX.orange });
  let along = NOSE + 0.3;
  for (const kind of PRINT) {
    const { cell, metres } = PANELS[kind];
    if (along + metres > length - NOSE * 0.6) break;
    layBand(mesh, at, HALF * 0.96, along, along + metres, PRINT_Y + 0.003, 0xffffff, cell);
    along += metres;
  }
}

function placeFlag(spline, { startS, lateral }) {
  const s = spline.wrapS(startS + VALUE_LINE.before - FLAG.beforeGoods);
  const side = Math.sign(lateral);
  const edge = spline.sampleAtS(s).halfWidth;
  return { s, side, edge, middle: side * (edge + FLAG.w / 2 - FLAG.into) };
}

// For the signs that hang from the roof, so that none is hidden behind a flag.
export function valueFlagPlaces(circuit) {
  return valueLinesOf(circuit).map((strip) => {
    const { s, middle } = placeFlag(circuit.spline, strip);
    const { x, z } = circuit.spline.pointAt(s, middle);
    return { s, x, z, y: FLAG.y, w: FLAG.w, h: FLAG.h };
  });
}

function hangFlag(mesh, spline, strip) {
  const { s, side, edge, middle } = placeFlag(spline, strip);
  const frame = frameFacingShoppers(spline, s);
  mesh.box(frame, [side * (edge + FLAG.post), (FLAG.y + FLAG.h / 2) / 2, -0.1], [0.2, FLAG.y + FLAG.h / 2, 0.2], HEX.ink);
  mesh.box(frame, [middle, FLAG.y, 0], [FLAG.w + 0.24, FLAG.h + 0.24, 0.12], HEX.ink);
  mesh.box(frame, [middle, FLAG.y, 0.06], [FLAG.w, FLAG.h, 0.06], HEX.ink, FLAG_PRINT);
}

export function buildValueLinePaint(circuit) {
  const mesh = createFlyerMesh({ sunLift: 2.4 });
  for (const strip of valueLinesOf(circuit)) {
    layStrip(mesh, circuit.spline, strip);
    hangFlag(mesh, circuit.spline, strip);
  }
  const paint = mesh.toMesh(createFlyerMaterial(paintPanels()), { receiveShadow: true });
  paint.name = 'value_line';
  return paint;
}
