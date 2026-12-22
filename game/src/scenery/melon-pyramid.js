// Fresh Hall's landmark and lap-two hazard: a stepped mountain of striped watermelons on a price-carded
// crate, with a giant melon hanging over it so it can be spotted from across the store.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createPrintMaterial } from '../halftone-print.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { css, paintTexture, paintWord } from './sign-painter.js';

const LAYERS = [4, 3, 2, 1];
const PITCH = 0.86;
const CRATE_H = 0.9;
const CRATE_W = 3.7;

function paintMelonSkin() {
  return paintTexture(512, 128, (ctx) => {
    ctx.fillStyle = css(HEX.avocado);
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = css(HEX.ink);
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      for (let y = 0; y <= 128; y += 16) ctx.lineTo(i * 64 + 8 + ((y / 16) % 2) * 9, y);
      for (let y = 128; y >= 0; y -= 16) ctx.lineTo(i * 64 + 32 + ((y / 16) % 2) * 9, y);
      ctx.fill();
    }
  }, { repeat: true });
}

function paintCrateCard() {
  return paintTexture(512, 128, (ctx) => {
    ctx.fillStyle = css(HEX.gold);
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = css(HEX.tomato);
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillRect(0, 114, 512, 14);
    paintWord(ctx, 'MELONS 45¢', 256, 64, 70, HEX.ink, 480);
  });
}

export function buildMelonPyramid(pyramid, heading) {
  const pyramidGroup = new THREE.Group();
  pyramidGroup.position.set(pyramid.x, 0, pyramid.z);
  pyramidGroup.rotation.y = heading;

  const crate = createFlyerMesh({ sunLift: 1.3 });
  const frame = { x: 0, z: 0, rightX: 1, rightZ: 0, outX: 0, outZ: 1 };
  crate.box(frame, [0, CRATE_H / 2, 0], [CRATE_W, CRATE_H, CRATE_W], HEX.wood);
  crate.box(frame, [0, CRATE_H - 0.02, 0], [CRATE_W + 0.24, 0.2, CRATE_W + 0.24], HEX.orange);
  crate.box(frame, [0, 0.1, 0], [CRATE_W + 0.24, 0.2, CRATE_W + 0.24], HEX.orange);
  crate.box(frame, [0, 10.9, 0], [0.1, 2.6, 0.1], HEX.ink);
  pyramidGroup.add(crate.toMesh(createFlyerMaterial(), { castShadow: true, receiveShadow: true }));

  const cardMaterial = createPrintMaterial({ color: 0xffffff, map: paintCrateCard() });
  const card = new THREE.PlaneGeometry(CRATE_W - 0.3, 0.6);
  for (const facing of [0, Math.PI]) {
    const front = new THREE.Mesh(card, cardMaterial);
    front.position.set(0, 0.48, (facing ? -1 : 1) * (CRATE_W / 2 + 0.02));
    front.rotation.y = facing;
    pyramidGroup.add(front);
  }

  const skin = createPrintMaterial({ color: 0xffffff, map: paintMelonSkin() });
  const melon = new THREE.SphereGeometry(0.48, 14, 9).scale(1, 0.88, 1);
  const melonsStack = new THREE.InstancedMesh(melon, skin, LAYERS.reduce((sum, n) => sum + n * n, 0));
  const spot = new THREE.Object3D();
  let index = 0;
  LAYERS.forEach((perSide, layer) => {
    const start = (-(perSide - 1) * PITCH) / 2;
    for (let i = 0; i < perSide * perSide; i++) {
      const ix = i % perSide;
      const iz = Math.floor(i / perSide);
      spot.position.set(start + ix * PITCH, CRATE_H + 0.46 + layer * 0.66, start + iz * PITCH);
      spot.rotation.set((ix - iz) * 0.25, ix * 1.1 + iz * 0.7, (iz + layer) * 0.2);
      spot.updateMatrix();
      melonsStack.setMatrixAt(index++, spot.matrix);
    }
  });
  melonsStack.castShadow = true;
  melonsStack.receiveShadow = true;

  const giantMelon = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 14).scale(1.2, 1, 1), skin);
  giantMelon.position.y = 8;
  pyramidGroup.add(melonsStack, giantMelon);
  pyramidGroup.userData.melonsStack = melonsStack;
  return pyramidGroup;
}
