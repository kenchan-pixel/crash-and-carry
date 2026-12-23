// Closing Bell's landmark: the giant clock over Clock Turn, stuck at 11:58.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingShoppers } from './flyer-mesh.js';
import { foldAwayOverhead } from './fold-away-overhead.js';
import { css, paintBurst, paintDisc, paintTexture, paintWord } from './sign-painter.js';

export const CLOCK = { size: 7.4, y: 7.9 };

function paintClockFace() {
  return paintTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = css(HEX.tomato);
    ctx.fillRect(30, 30, 964, 964);
    ctx.translate(512, 512);
    paintBurst(ctx, 0, 0, 476, 415, 24, HEX.gold);
    paintDisc(ctx, 0, 0, 408, HEX.ink);
    paintDisc(ctx, 0, 0, 376, HEX.paper);
    const hand = (turn, from, to, width, hex) => {
      ctx.save();
      ctx.rotate(turn * Math.PI * 2);
      ctx.fillStyle = css(hex);
      ctx.fillRect(-width / 2, -to, width, to - from);
      ctx.restore();
    };
    for (let i = 0; i < 12; i++) hand(i / 12, i % 3 === 0 ? 272 : 310, 356, 24, HEX.ink);
    ctx.fillStyle = css(HEX.ink);
    ctx.fillRect(-200, 98, 400, 150);
    paintWord(ctx, '11:58', 0, 173, 118, HEX.gold, 370);
    hand((11 + 58 / 60) / 12, -40, 200, 46, HEX.ink);
    hand(58 / 60, -40, 300, 32, HEX.tomato);
    paintDisc(ctx, 0, 0, 40, HEX.ink);
  });
}

export function buildClosingTimeClock(spline, clockS) {
  const frame = frameFacingShoppers(spline, clockS);
  const half = spline.sampleAtS(clockS).halfWidth + 1.3;
  const group = new THREE.Group();
  const gantry = createFlyerMesh({ sunLift: 1.3 });
  for (const x of [-half, half]) {
    gantry.box(frame, [x, 4.6, 0], [1.1, 9.2, 1.1], HEX.tomato);
    gantry.box(frame, [x, 0.6, 0], [1.4, 1.2, 1.4], HEX.ink);
  }
  gantry.box(frame, [0, CLOCK.y, 0], [half * 2 + 1.6, 1.2, 1], HEX.tomato);
  group.add(gantry.toMesh(createFlyerMaterial(), { castShadow: true }));

  // The dial swings away before the top of the picture cuts it off; the gantry stays.
  const face = new THREE.PlaneGeometry(CLOCK.size, CLOCK.size);
  const material = foldAwayOverhead(new THREE.MeshBasicMaterial({ map: paintClockFace() }), CLOCK.size / 2);
  for (const facing of [1, -1]) {
    const dial = new THREE.Mesh(face, material);
    dial.position.set(frame.x + frame.outX * facing * 0.56, CLOCK.y, frame.z + frame.outZ * facing * 0.56);
    dial.rotation.y = Math.atan2(frame.outX * facing, frame.outZ * facing);
    group.add(dial);
  }
  return group;
}
