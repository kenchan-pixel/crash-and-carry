// Signs over the aisle: wide department banners across the road and big starburst price cards at its edges.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { bendAt } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingShoppers, placeInFrame } from './flyer-mesh.js';
import { foldAwayOverhead } from './fold-away-overhead.js';
import { cellOf, css, paintDisc, paintTexture, paintWord } from './sign-painter.js';

const BURST_CARDS = [
  [['2 FOR', 104], ['$1', 230], HEX.tomato, HEX.paper],
  [['HOT', 150], ['BUY', 150], HEX.mustard, HEX.ink],
  [['WOW!', 96], ['99¢', 200], HEX.orange, HEX.paper],
  [['BIG', 130], ['SALE', 170], HEX.tomato, HEX.gold],
  [['SAVE', 130], ['50¢', 180], HEX.gold, HEX.tomato],
  [['3 LB', 110], ['49¢', 200], HEX.teal, HEX.paper],
  [['LAST', 140], ['NIGHT', 140], HEX.rivalPurple, HEX.gold],
  [['BUY 1', 110], ['GET 1', 130], HEX.avocado, HEX.paper],
];
const CARD = 512;
const BURST_POINTS = 14;
const BURST_RADIUS = 1.95;
const BURST_GAP = 15;
const BURST_TRY_STEP = 3;
const BURST_HEIGHT = 6.3;
const ROOF_HOOK = 12.2;
const BANNER = { w: 11.5, h: 2.9, y: 8.6 };

function paintBurstCards() {
  return paintTexture(CARD * 4, CARD * 2, (ctx) => {
    BURST_CARDS.forEach(([top, bottom, ground, ink], i) => {
      ctx.save();
      ctx.translate((i % 4) * CARD, (i >> 2) * CARD);
      ctx.beginPath();
      ctx.rect(0, 0, CARD, CARD);
      ctx.clip();
      ctx.fillStyle = css(ground);
      ctx.fillRect(0, 0, CARD, CARD);
      ctx.translate(CARD / 2, CARD / 2);
      ctx.rotate(-0.1);
      paintWord(ctx, top[0], 0, -84, top[1], ink, 330);
      paintWord(ctx, bottom[0], 0, 66, bottom[1], ink, 370);
      ctx.restore();
    });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, CARD * 2 - 20, 20, 20);
  });
}

function addBurst(mesh, frame, radius, card) {
  const ring = (scale, z) => Array.from({ length: BURST_POINTS * 2 }, (_, i) => {
    const a = (i / (BURST_POINTS * 2)) * Math.PI * 2;
    const r = radius * scale * (i % 2 === 0 ? 1 : 0.8);
    return placeInFrame(frame, Math.cos(a) * r, Math.sin(a) * r, z);
  });
  const uv = (scale) => Array.from({ length: BURST_POINTS * 2 }, (_, i) => {
    const a = (i / (BURST_POINTS * 2)) * Math.PI * 2;
    const r = 0.49 * scale * (i % 2 === 0 ? 1 : 0.8);
    return [((card % 4) + 0.5 + Math.cos(a) * r) / 4, 1 - ((card >> 2) + 0.5 - Math.sin(a) * r) / 2];
  });
  const middle = [((card % 4) + 0.5) / 4, 1 - ((card >> 2) + 0.5) / 2];
  const plain = Array.from({ length: BURST_POINTS * 2 }, () => [0.004, 0.004]);
  mesh.printedFan(placeInFrame(frame, 0, 0, 0), ring(1.1, 0), HEX.ink, [0.004, 0.004], plain);
  mesh.printedFan(placeInFrame(frame, 0, 0, 0.05), ring(1, 0.05), 0xffffff, middle, uv(1));
  mesh.box(frame, [0, (radius + ROOF_HOOK - BURST_HEIGHT) / 2, -0.05], [0.09, ROOF_HOOK - BURST_HEIGHT - radius, 0.09], HEX.ink);
}

// Every sign is its own mesh around its own origin, so each can fold away on its own.
function hangSign(group, frame, y, material, draw) {
  const mesh = createFlyerMesh({ sunLift: 3.2 });
  draw(mesh, { ...frame, x: 0, z: 0 });
  const sign = mesh.toMesh(material);
  sign.position.set(frame.x, y, frame.z);
  group.add(sign);
}

export function buildPriceBursts(circuit, sightLines, isOpen) {
  const { spline, totalLength } = circuit;
  const group = new THREE.Group();
  const material = foldAwayOverhead(createFlyerMaterial(paintBurstCards()), BURST_RADIUS * 1.15);
  const size = BURST_RADIUS * 2.2;
  let lastS = -BURST_GAP;
  let count = 0;
  for (let s = 0; s < totalLength - BURST_GAP; s += BURST_TRY_STEP) {
    if (s - lastS < BURST_GAP || !isOpen(s) || Math.abs(bendAt(spline, s)) > 1 / 20) continue;
    const side = count % 2 === 0 ? -1 : 1;
    const frame = frameFacingShoppers(spline, s, side * (spline.sampleAtS(s).halfWidth - 0.2));
    if (!sightLines.hangIfFree({ s, x: frame.x, z: frame.z, y: BURST_HEIGHT, w: size, h: size })) continue;
    const card = (count * 3) % BURST_CARDS.length;
    hangSign(group, frame, BURST_HEIGHT, material, (mesh, local) => addBurst(mesh, local, BURST_RADIUS, card));
    lastS = s;
    count += 1;
  }
  return group;
}

function paintBanners(banners) {
  const [w, h] = [1024, 256];
  return paintTexture(w, h * 6, (ctx) => {
    banners.forEach(([word, , ground], i) => {
      const y = i * h;
      const light = ground === HEX.mustard || ground === HEX.frostGlow;
      ctx.fillStyle = css(ground);
      ctx.fillRect(0, y, w, h);
      ctx.fillStyle = css(HEX.paper);
      ctx.fillRect(0, y + 18, w, 14);
      ctx.fillRect(0, y + h - 32, w, 14);
      paintDisc(ctx, 0, y + h / 2, 74, HEX.paper);
      paintDisc(ctx, 0, y + h / 2, 48, light ? HEX.tomato : HEX.gold);
      paintDisc(ctx, w, y + h / 2, 74, HEX.paper);
      paintDisc(ctx, w, y + h / 2, 48, light ? HEX.tomato : HEX.gold);
      paintWord(ctx, word, w / 2, y + h / 2, 132, light ? HEX.ink : HEX.paper, 800);
    });
  });
}

function addBanner(mesh, frame, row) {
  const cell = cellOf(1024, 1536, 0, row * 256, 1024, 256);
  const plain = { u0: 0.5, u1: 0.5, v0: 1 - (row * 256 + 25) / 1536, v1: 1 - (row * 256 + 25) / 1536 };
  const face = (z, w, h, hex, uv) => {
    for (const facing of [1, -1]) {
      const at = (x, y) => placeInFrame(frame, facing * x * w, y * h, facing * z);
      mesh.quad(at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5), hex, uv);
    }
  };
  face(0.04, BANNER.w + 0.4, BANNER.h + 0.4, HEX.ink, plain);
  face(0.1, BANNER.w, BANNER.h, 0xffffff, cell);
  for (const x of [-BANNER.w * 0.4, BANNER.w * 0.4]) {
    const at = (dx, y) => placeInFrame(frame, x + dx, y, 0);
    const [low, hook] = [BANNER.h / 2, ROOF_HOOK - BANNER.y];
    mesh.quad(at(-0.07, low), at(0.07, low), at(0.07, hook), at(-0.07, hook), HEX.ink, plain);
  }
}

export function buildDepartmentBanners(circuit, banners, sightLines) {
  const { spline, totalLength } = circuit;
  const group = new THREE.Group();
  const material = foldAwayOverhead(createFlyerMaterial(paintBanners(banners)), BANNER.h / 2 + 0.3);
  banners.forEach(([, sFrac], row) => {
    const s = sFrac * totalLength;
    const frame = frameFacingShoppers(spline, s);
    if (!sightLines.hangIfFree({ s, x: frame.x, z: frame.z, y: BANNER.y, w: BANNER.w + 0.6, h: BANNER.h + 0.6 })) return;
    hangSign(group, frame, BANNER.y, material, (mesh, local) => addBanner(mesh, local, row));
  });
  return group;
}
