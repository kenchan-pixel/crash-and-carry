// Frozen Vault: slippery ice sheets, open chillers full of glowing stock, plastic strip curtains
// hung over the aisle, and snow drifts along the kerbs.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlatPrintMaterial } from '../halftone-print.js';
import { traceAisleEdge } from './aisle-edges.js';
import { buildZoneRibbon } from './aisle-zone-ribbon.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingAisle, frameFacingShoppers, placeInFrame } from './flyer-mesh.js';
import { css, paintTexture } from './sign-painter.js';

const FREEZER = { w: 8.6, h: 1.25, d: 2.1, out: 2.6 };
const CURTAIN = { beam: 8.2, drop: 2.7, strips: 26 };
const STOCK_INKS = [HEX.tomato, HEX.mustard, HEX.orange, HEX.teal, HEX.paper];

function paintIce() {
  return paintTexture(256, 256, (ctx) => {
    ctx.fillStyle = css(HEX.frostGlow);
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = css(HEX.frostFloorA);
    for (const [y, thick] of [[80, 44], [170, 16], [230, 30]]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y - 60);
      ctx.lineTo(256, y - 60 + thick);
      ctx.lineTo(0, y + thick);
      ctx.fill();
    }
    ctx.fillRect(0, 0, 10, 256);
    ctx.fillRect(246, 0, 10, 256);
  }, { repeat: true });
}

function buildIceSheets(spline, iceZones) {
  const group = new THREE.Group();
  const material = createFlatPrintMaterial({ color: 0xffffff, map: paintIce() });
  for (const zone of iceZones) {
    group.add(buildZoneRibbon(spline, zone.startS, zone.endS, { y: 0.028, inset: 0.8, repeatLength: 8, material }));
  }
  return group;
}

function addFreezer(mesh, glow, frame, index) {
  const { w, h, d } = FREEZER;
  mesh.box(frame, [0, h / 2, d / 2 - 0.1], [w, h, 0.2], HEX.paper);
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) mesh.box(frame, [x, h / 2, 0], [0.2, h, d], HEX.paper);
  mesh.box(frame, [0, h * 0.42, d / 2 + 0.01], [w, 0.26, 0.04], HEX.teal);
  mesh.box(frame, [0, 0.12, 0], [w + 0.1, 0.24, d + 0.1], HEX.rivalNavy);
  const bed = (x, z) => placeInFrame(frame, x, h * 0.72, z);
  glow.quad(bed(-w / 2, d / 2), bed(w / 2, d / 2), bed(w / 2, -d / 2), bed(-w / 2, -d / 2), HEX.frostGlow);
  for (let i = 0; i < 18; i++) {
    const spot = [-w / 2 + 0.6 + (i % 9) * 0.92, h * 0.86, i < 9 ? 0.45 : -0.45];
    mesh.box(frame, spot, [0.66, 0.42, 0.62], STOCK_INKS[(i * 3 + index + 5) % STOCK_INKS.length]);
  }
  // Lit back panel under a frosted canopy, like an open supermarket chiller.
  mesh.box(frame, [0, 1.9, -d / 2], [w, 2.6, 0.16], HEX.teal);
  const back = (x, y) => placeInFrame(frame, x, y, -d / 2 + 0.1);
  glow.quad(back(-w / 2 + 0.2, h), back(w / 2 - 0.2, h), back(w / 2 - 0.2, 2.9), back(-w / 2 + 0.2, 2.9), HEX.frostGlow);
  for (let i = 0; i < 9; i++) {
    mesh.box(frame, [-w / 2 + 0.6 + i * 0.92, 1.95, -d / 2 + 0.3], [0.6, 0.8, 0.3], STOCK_INKS[(i + index + 5) % STOCK_INKS.length]);
  }
  mesh.box(frame, [0, 3.2, -0.3], [w + 0.2, 0.56, d * 0.8], HEX.rivalNavy);
}

function addStripCurtain(mesh, spline, s) {
  const frame = frameFacingShoppers(spline, s);
  const half = spline.sampleAtS(s).halfWidth + 1.2;
  mesh.box(frame, [0, CURTAIN.beam, 0], [half * 2 + 0.8, 0.7, 0.8], HEX.rivalNavy);
  for (const x of [-half, half]) mesh.box(frame, [x, CURTAIN.beam / 2, 0], [0.7, CURTAIN.beam, 0.7], HEX.rivalNavy);
  const width = (half * 2) / CURTAIN.strips;
  for (let i = 0; i < CURTAIN.strips; i++) {
    const x = -half + (i + 0.5) * width;
    const drop = CURTAIN.drop * (0.6 + (x / half) ** 2 * 1.2);
    mesh.box(frame, [x, CURTAIN.beam - 0.3 - drop / 2, 0], [width * 0.86, drop, 0.06], i % 2 === 0 ? HEX.frostGlow : HEX.paper);
  }
}

function addSnowDrifts(mesh, circuit) {
  for (const side of [-1, 1]) {
    traceAisleEdge(circuit, side, 0.7, 90, 5).forEach((point, i) => {
      if (!point.clear || (i * 7) % 5 > 2) return;
      const size = 0.7 + ((i * 13) % 7) * 0.12;
      const peak = [point.x, 0.25 + size * 0.42, point.z];
      const rim = Array.from({ length: 7 }, (_, k) => {
        const a = (-k / 7) * Math.PI * 2;
        return [point.x + Math.cos(a) * size, 0.24, point.z + Math.sin(a) * size];
      });
      rim.forEach((p, k) => mesh.tri(peak, p, rim[(k + 1) % 7], HEX.paper));
    });
  }
}

export function buildFrozenVaultProps(circuit) {
  const { spline } = circuit;
  const group = buildIceSheets(spline, circuit.iceZones);
  const props = createFlyerMesh({ sunLift: 1.2 });
  const glow = createFlyerMesh();
  circuit.landmarks.chestFreezerS.forEach((s, i) => {
    for (const side of [-1, 1]) addFreezer(props, glow, frameFacingAisle(spline, s, side, FREEZER.out), i + side);
  });
  for (const sFrac of [0.07, 0.42, 0.8]) addStripCurtain(props, spline, sFrac * circuit.totalLength);
  addSnowDrifts(props, circuit);
  group.add(
    props.toMesh(createFlyerMaterial(), { castShadow: true }),
    glow.toMesh(new THREE.MeshBasicMaterial({ vertexColors: true }))
  );
  return group;
}
