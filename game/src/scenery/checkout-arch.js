// Start and finish: the tomato CHECKOUT arch with its chasing bulbs, the checkered floor band,
// painted grid slots, and staffed-looking checkout counters under striped awnings on both sides.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingAisle, frameFacingShoppers, placeInFrame } from './flyer-mesh.js';
import { css, paintBurst, paintTexture, paintWord } from './sign-painter.js';

const LEG_W = 2.1;
const OPENING_H = 6.4;
const ARCH_H = 11;
const ARCH_DEPTH = 1.7;

function archOutline(halfWidth, height, radius) {
  const points = [[-halfWidth, 0], [-halfWidth, height - radius]];
  for (let i = 1; i <= 10; i++) {
    const a = Math.PI - (i / 10) * (Math.PI / 2);
    points.push([-halfWidth + radius + Math.cos(a) * radius, height - radius + Math.sin(a) * radius]);
  }
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 - (i / 10) * (Math.PI / 2);
    points.push([halfWidth - radius + Math.cos(a) * radius, height - radius + Math.sin(a) * radius]);
  }
  points.push([halfWidth, 0]);
  return points;
}

// One nested band of the arch, printed on both faces, between two outlines with equal point counts.
function addArchBand(mesh, frame, inner, outer, depth, hex) {
  const at = ([x, y], z) => placeInFrame(frame, x, y, z);
  for (let i = 0; i < inner.length - 1; i++) {
    const [a, b, c, d] = [inner[i], inner[i + 1], outer[i + 1], outer[i]];
    mesh.quad(at(a, depth), at(b, depth), at(c, depth), at(d, depth), hex);
    mesh.quad(at(b, -depth), at(a, -depth), at(d, -depth), at(c, -depth), hex);
  }
}

function addArchRim(mesh, frame, outline, depth, hex, inward) {
  const at = ([x, y], z) => placeInFrame(frame, x, y, z);
  for (let i = 0; i < outline.length - 1; i++) {
    const [a, b] = inward ? [outline[i + 1], outline[i]] : [outline[i], outline[i + 1]];
    mesh.quad(at(a, depth), at(b, depth), at(b, -depth), at(a, -depth), hex);
  }
}

// Two boards in one texture (×5 above ×3); switching only slides the UV window.
function paintCheckoutSign() {
  const texture = paintTexture(1536, 640, (ctx, w, h) => {
    [['×5', HEX.mustard, HEX.ink, HEX.tomato], ['×3', HEX.tomato, HEX.paper, HEX.ink]].forEach(([times, ground, ink, burst], row) => {
      const y = (row * h) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, w, h / 2);
      ctx.clip();
      ctx.fillStyle = css(ground);
      ctx.fillRect(0, y, w, h / 2);
      ctx.strokeStyle = css(HEX.paper);
      ctx.lineWidth = 12;
      ctx.strokeRect(20, y + 20, w - 40, h / 2 - 40);
      paintWord(ctx, 'CHECKOUT', 560, y + h / 4, 180, ink, 980);
      paintBurst(ctx, 1290, y + h / 4, 178, 138, 16, burst);
      paintWord(ctx, times, 1290, y + h / 4, 150, HEX.paper, 260);
      ctx.restore();
    });
  });
  texture.repeat.set(1, 0.5);
  texture.offset.set(0, 0.5);
  return texture;
}

function buildArchSign(frame, width) {
  const texture = paintCheckoutSign();
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const sign = new THREE.Group();
  sign.position.set(frame.x, 0, frame.z);
  sign.rotation.y = Math.atan2(frame.outX, frame.outZ);
  const height = (width * 320) / 1536;
  const face = new THREE.PlaneGeometry(width, height);
  for (const facing of [1, -1]) {
    const board = new THREE.Mesh(face, material);
    board.position.set(0, OPENING_H + 0.55 + height / 2, facing * (ARCH_DEPTH / 2 + 0.24));
    board.rotation.y = facing > 0 ? 0 : Math.PI;
    sign.add(board);
  }
  sign.userData.setMultiplier = (multiplier) => {
    texture.offset.y = multiplier <= 3.5 ? 0 : 0.5;
  };
  return sign;
}

function buildBulbs(frame, outline) {
  const spots = [];
  let carry = 0;
  for (let i = 0; i < outline.length - 1; i++) {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[i + 1];
    const length = Math.hypot(bx - ax, by - ay);
    for (; carry < length; carry += 0.92) {
      const t = carry / length;
      for (const facing of [1, -1]) spots.push(placeInFrame(frame, ax + (bx - ax) * t, ay + (by - ay) * t, facing * (ARCH_DEPTH / 2 + 0.06)));
    }
    carry -= length;
  }
  const bulbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.23, 1), new THREE.MeshBasicMaterial({ color: HEX.paper }), spots.length);
  const matrix = new THREE.Matrix4();
  spots.forEach(([x, y, z], i) => bulbs.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
  return bulbs;
}

function addCheckerBand(mesh, spline, halfWidth) {
  const cell = 1.05;
  const across = Math.ceil((halfWidth * 2) / cell / 2) * 2;
  const step = (halfWidth * 2) / across;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < across; col++) {
      const at = (ds, lateral) => {
        const p = spline.pointAt(ds, lateral);
        return [p.x, 0.04, p.z];
      };
      const x = -halfWidth + col * step;
      const s = (row - 2) * cell;
      mesh.quad(at(s, x), at(s, x + step), at(s + cell, x + step), at(s + cell, x), (row + col) % 2 ? HEX.ink : HEX.paper);
    }
  }
}

function addGridSlot(mesh, slot, hex) {
  const [sin, cos] = [Math.sin(slot.heading), Math.cos(slot.heading)];
  const at = (x, ahead) => [slot.x - cos * x + sin * ahead, 0.036, slot.z + sin * x + cos * ahead];
  const bar = (x0, z0, x1, z1) => mesh.quad(at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1), hex);
  bar(-1.25, 1.75, 1.25, 2.05);
  bar(-1.25, -0.4, -1, 1.75);
  bar(1, -0.4, 1.25, 1.75);
}

function addCheckoutCounter(mesh, frame, laneHex) {
  mesh.box(frame, [0, 0.55, 0], [3.4, 1.1, 1.3], laneHex);
  mesh.box(frame, [0, 1.16, 0], [3.7, 0.16, 1.6], HEX.paper);
  mesh.box(frame, [0.9, 1.6, 0], [0.9, 0.72, 0.8], HEX.ink);
  mesh.box(frame, [0.9, 1.72, 0.42], [0.62, 0.3, 0.06], HEX.gold);
  mesh.box(frame, [-0.8, 1.45, 0], [0.7, 0.44, 0.6], HEX.orange);
  for (const x of [-1.75, 1.75]) mesh.box(frame, [x, 1.9, -0.55], [0.16, 3.8, 0.16], HEX.ink);
  const at = (x, y, z) => placeInFrame(frame, x, y, z);
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    const x0 = -2.1 + (i * 4.2) / stripes;
    const x1 = x0 + 4.2 / stripes;
    const hex = i % 2 === 0 ? HEX.tomato : HEX.paper;
    mesh.quad(at(x0, 3.1, 1.15), at(x1, 3.1, 1.15), at(x1, 3.95, -0.6), at(x0, 3.95, -0.6), hex);
    mesh.quad(at(x0, 2.7, 1.15), at(x1, 2.7, 1.15), at(x1, 3.1, 1.15), at(x0, 3.1, 1.15), hex);
    mesh.quad(at(x1, 3.95, -0.61), at(x0, 3.95, -0.61), at(x0, 2.7, -0.61), at(x1, 2.7, -0.61), hex);
  }
}

export function buildCheckoutArch(circuit) {
  const { spline, gridSlots } = circuit;
  const group = new THREE.Group();
  const frame = frameFacingShoppers(spline, 0);
  const { halfWidth } = spline.sampleAtS(0);
  const inside = halfWidth + 0.75;
  const outside = inside + LEG_W;

  const arch = createFlyerMesh({ sunLift: 2.4 });
  const band = (t, r) => archOutline(inside + (outside - inside) * t, OPENING_H + (ARCH_H - OPENING_H) * t, r);
  const [edge, step1, step2, rim] = [band(0, 2.4), band(0.13, 2.7), band(0.26, 3), band(1, 4.6)];
  addArchBand(arch, frame, edge, step1, ARCH_DEPTH / 2, HEX.gold);
  addArchBand(arch, frame, step1, step2, ARCH_DEPTH / 2, HEX.paper);
  addArchBand(arch, frame, step2, rim, ARCH_DEPTH / 2, HEX.tomato);
  addArchRim(arch, frame, edge, ARCH_DEPTH / 2, HEX.orange, true);
  addArchRim(arch, frame, rim, ARCH_DEPTH / 2, HEX.mustard, false);
  const signWidth = halfWidth * 2 - 0.6;
  arch.box(frame, [0, OPENING_H + 0.55 + (signWidth * 320) / 1536 / 2, 0], [signWidth + 0.4, (signWidth * 320) / 1536 + 0.4, ARCH_DEPTH + 0.36], HEX.ink);
  for (const side of [-1, 1]) {
    for (const [ahead, hex] of [[-6.5, HEX.teal], [6.5, HEX.avocado]]) {
      addCheckoutCounter(arch, frameFacingAisle(spline, ahead, side, 2.3), hex);
    }
  }

  const floor = createFlyerMesh();
  addCheckerBand(floor, spline, halfWidth);
  gridSlots.forEach((slot) => addGridSlot(floor, slot, HEX.tomato));

  const finishArchSign = buildArchSign(frame, signWidth);
  group.add(
    arch.toMesh(createFlyerMaterial(), { castShadow: true }),
    floor.toMesh(createFlatPrintMaterial({ color: 0xffffff, vertexColors: true }), { receiveShadow: true }),
    buildBulbs(frame, band(0.9, 4.4)),
    finishArchSign
  );
  return { archGroup: group, finishArchSign };
}
