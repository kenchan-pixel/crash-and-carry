// 1970s chunky shopping-cart kart rigs, distinct shopper hats, rear wire basket
// with dynamic towering grocery stack, rear CRT TV shield, and SPIN! starburst.

import * as THREE from 'three';
import { CART, HEX, PALETTE } from './tuning.js';
import {
  addInkOutline,
  createGroundShadow,
  createMatteMaterial,
  getVertexColorMatteMaterial,
  mergeColoredParts,
} from './ink-outline.js';
import { createGoodMesh, createHazardMesh } from './goods-models.js';

const NUMBER_PLATE_CACHE = new Map();
let sharedSpinStarMat = null;

const box = (w, h, d, colorHex, pos, rot) => ({ geo: new THREE.BoxGeometry(w, h, d), colorHex, pos, rot });
const cyl = (rt, rb, h, seg, colorHex, pos, rot) => ({ geo: new THREE.CylinderGeometry(rt, rb, h, seg), colorHex, pos, rot });
const sph = (r, ws, hs, colorHex, pos, phiLen, thetaLen) => ({
  geo: new THREE.SphereGeometry(r, ws, hs, 0, phiLen ?? Math.PI * 2, 0, thetaLen ?? Math.PI), colorHex, pos,
});

// 20 deterministic stack slots rising inside and towering ABOVE the rear wire basket
const STACK_SLOTS = (() => {
  const slots = [];
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (let layer = 0; layer < 3; layer++) {
    const spread = 0.25 - layer * 0.025;
    for (let c = 0; c < 4; c++) {
      slots.push({
        x: corners[c][0] * spread, y: layer * 0.42, z: corners[c][1] * (spread - layer * 0.03),
        ry: ((layer * 4 + c) % 2 === 0 ? 1 : -1) * (0.14 + (c % 3) * 0.06), rz: 0,
      });
    }
  }
  const peak = [
    [-0.15, 1.24, -0.06, 0.32, 0.06], [0.16, 1.24, 0.06, -0.28, -0.05], [0, 1.62, -0.04, 0.18, 0.07],
    [-0.12, 1.98, 0.04, -0.24, -0.08], [0.12, 2.02, -0.04, 0.22, 0.08], [0, 2.38, 0, 0.1, -0.06],
    [0, 2.74, 0, -0.2, 0.06], [0, 3.08, 0, 0.26, -0.05],
  ];
  for (const [x, y, z, ry, rz] of peak) slots.push({ x, y, z, ry, rz });
  return slots;
})();

function buildCartChassisGeometry(colorHex) {
  const parts = [
    box(1.18, 0.16, 2.48, HEX.wood, [0, 0.34, 0]),
    box(0.14, 0.2, 2.32, colorHex, [-0.64, 0.38, 0]), box(0.14, 0.2, 2.32, colorHex, [0.64, 0.38, 0]),
    // Front wooden bumper bar (+Z forward) with mustard caps & rear bumper
    box(1.48, 0.22, 0.22, HEX.wood, [0, 0.39, 1.32]),
    box(0.18, 0.26, 0.26, HEX.mustard, [-0.68, 0.39, 1.32]), box(0.18, 0.26, 0.26, HEX.mustard, [0.68, 0.39, 1.32]),
    box(1.42, 0.18, 0.16, HEX.wood, [0, 0.37, -1.32]),
    // Steering column, handlebar & high front shopper seat
    cyl(0.055, 0.07, 0.86, 8, HEX.ink, [0, 0.78, 1.02], [-0.24, 0, 0]),
    cyl(0.055, 0.055, 0.88, 8, colorHex, [0, 1.18, 0.92], [0, 0, Math.PI * 0.5]),
    box(0.86, 0.16, 0.56, colorHex, [0, 0.86, 0.56]), box(0.18, 0.42, 0.42, HEX.wood, [0, 0.62, 0.56]),
    // Rear open wire-grid shopping basket flaring upward & facing chase camera
    box(1.22, 0.1, 1.42, HEX.paperLight, [0, 0.5, -0.52]),
    box(1.28, 0.22, 0.08, colorHex, [0, 0.58, -1.22]), box(1.28, 0.22, 0.08, colorHex, [0, 0.58, 0.18]),
    box(0.08, 0.22, 1.44, colorHex, [-0.62, 0.58, -0.52]), box(0.08, 0.22, 1.44, colorHex, [0.62, 0.58, -0.52]),
    box(1.48, 0.1, 0.1, colorHex, [0, 1.24, -1.28]), box(1.48, 0.1, 0.1, colorHex, [0, 1.28, 0.24]),
    box(0.1, 0.1, 1.56, colorHex, [-0.72, 1.26, -0.52]), box(0.1, 0.1, 1.56, colorHex, [0.72, 1.26, -0.52]),
    cyl(0.05, 0.05, 0.8, 6, colorHex, [-0.66, 0.88, -1.24], [0.08, 0, 0.14]),
    cyl(0.05, 0.05, 0.8, 6, colorHex, [0.66, 0.88, -1.24], [0.08, 0, -0.14]),
    cyl(0.05, 0.05, 0.82, 6, colorHex, [-0.66, 0.9, 0.2], [-0.08, 0, 0.14]),
    cyl(0.05, 0.05, 0.82, 6, colorHex, [0.66, 0.9, 0.2], [-0.08, 0, -0.14]),
    box(0.04, 0.04, 1.5, HEX.ink, [-0.68, 0.92, -0.52]), box(0.04, 0.04, 1.5, HEX.ink, [0.68, 0.92, -0.52]),
    box(1.36, 0.04, 0.04, HEX.ink, [0, 0.92, -1.25]),
  ];
  for (let i = 0; i < 4; i++) {
    const z = -1.04 + i * 0.36;
    parts.push(box(0.04, 0.66, 0.04, HEX.ink, [-0.67, 0.9, z], [0, 0, 0.12]), box(0.04, 0.66, 0.04, HEX.ink, [0.67, 0.9, z], [0, 0, -0.12]));
  }
  for (let i = 0; i < 3; i++) {
    const x = -0.38 + i * 0.38;
    parts.push(box(0.04, 0.62, 0.04, HEX.ink, [x, 0.9, -1.25], [0.07, 0, 0]), box(0.04, 0.64, 0.04, HEX.ink, [x, 0.92, 0.21], [-0.07, 0, 0]));
  }
  return mergeColoredParts(parts);
}

function buildAxleGeometry() {
  const parts = [cyl(0.05, 0.05, 1.44, 6, HEX.wood, [0, 0, 0], [0, 0, Math.PI * 0.5])];
  for (const x of [-0.72, 0.72]) {
    parts.push(
      cyl(0.3, 0.3, 0.24, 12, HEX.ink, [x, 0, 0], [0, 0, Math.PI * 0.5]),
      cyl(0.16, 0.16, 0.26, 10, HEX.paper, [x, 0, 0], [0, 0, Math.PI * 0.5]),
      box(0.275, 0.22, 0.055, HEX.ink, [x, 0, 0])
    );
  }
  return mergeColoredParts(parts);
}

function buildHatParts(hatStyle, hatHex, colorHex) {
  if (hatStyle === 'cap') return [sph(0.28, 10, 7, hatHex, [0, 1.04, 0], Math.PI * 2, Math.PI * 0.55), box(0.38, 0.06, 0.32, hatHex, [0, 1.05, 0.24], [0.12, 0, 0]), sph(0.06, 6, 5, HEX.paper, [0, 1.32, 0])];
  if (hatStyle === 'sunhat') return [cyl(0.54, 0.56, 0.06, 12, hatHex, [0, 1.06, 0]), cyl(0.24, 0.29, 0.24, 10, hatHex, [0, 1.18, 0]), cyl(0.295, 0.295, 0.08, 10, HEX.tomato, [0, 1.12, 0])];
  if (hatStyle === 'ushanka') return [box(0.56, 0.32, 0.54, hatHex, [0, 1.16, -0.02]), box(0.14, 0.36, 0.26, hatHex, [-0.31, 0.92, -0.02], [0, 0, -0.14]), box(0.14, 0.36, 0.26, hatHex, [0.31, 0.92, -0.02], [0, 0, 0.14]), box(0.24, 0.14, 0.08, HEX.mustard, [0, 1.18, 0.25])];
  if (hatStyle === 'visor') return [cyl(0.28, 0.28, 0.12, 10, hatHex, [0, 1.06, 0]), box(0.46, 0.055, 0.34, hatHex, [0, 1.04, 0.26], [0.16, 0, 0]), sph(0.22, 8, 6, HEX.wood, [0, 1.18, -0.03])];
  if (hatStyle === 'beanie') return [sph(0.29, 10, 7, hatHex, [0, 1.02, 0], Math.PI * 2, Math.PI * 0.62), cyl(0.3, 0.3, 0.11, 10, HEX.paper, [0, 1.02, 0]), sph(0.12, 8, 6, HEX.mustard, [0, 1.34, 0])];
  if (hatStyle === 'beret') return [cyl(0.4, 0.34, 0.15, 10, hatHex, [-0.05, 1.15, 0], [0.06, 0, 0.28]), cyl(0.035, 0.035, 0.12, 6, HEX.ink, [-0.08, 1.26, 0], [0, 0, 0.28])];
  return [sph(0.32, 10, 8, hatHex, [0, 1.0, 0]), box(0.12, 0.38, 0.64, colorHex === hatHex ? HEX.tomato : colorHex, [0, 1.15, 0]), box(0.52, 0.15, 0.22, HEX.ink, [0, 1.0, 0.24])];
}

function buildShopperGeometry({ colorHex, hatStyle, hatHex }) {
  const parts = [
    box(0.62, 0.64, 0.42, colorHex, [0, 0.36, 0]),
    box(0.66, 0.13, 0.46, HEX.paper, [0, 0.64, 0]),
    box(0.16, 0.18, 0.56, colorHex, [-0.36, 0.5, 0.26], [0.22, -0.14, 0]),
    box(0.16, 0.18, 0.56, colorHex, [0.36, 0.5, 0.26], [0.22, 0.14, 0]),
  ];
  if (hatStyle === 'twin-caps') {
    for (const sx of [-0.23, 0.23]) {
      parts.push(
        sph(0.19, 9, 7, HEX.paperLight, [sx, 0.92, 0.02]),
        sph(0.21, 9, 6, hatHex, [sx, 0.97, 0.02], Math.PI * 2, Math.PI * 0.56),
        box(0.26, 0.05, 0.22, hatHex, [sx, 0.98, 0.19], [0.12, 0, 0]),
        box(0.05, 0.05, 0.05, HEX.ink, [sx - 0.06, 0.93, 0.19]), box(0.05, 0.05, 0.05, HEX.ink, [sx + 0.06, 0.93, 0.19])
      );
    }
  } else {
    parts.push(
      sph(0.26, 10, 8, HEX.paperLight, [0, 0.96, 0.02]),
      box(0.065, 0.07, 0.06, HEX.ink, [-0.09, 0.97, 0.25]), box(0.065, 0.07, 0.06, HEX.ink, [0.09, 0.97, 0.25]),
      ...buildHatParts(hatStyle, hatHex, colorHex)
    );
  }
  return mergeColoredParts(parts);
}

function getNumberPlateMaterial(number, colorHex) {
  const key = `${number}:${colorHex}`;
  if (NUMBER_PLATE_CACHE.has(key)) return NUMBER_PLATE_CACHE.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 160; canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PALETTE.ink; ctx.fillRect(0, 0, 160, 112);
  ctx.fillStyle = PALETTE.paper; ctx.fillRect(8, 8, 144, 96);
  ctx.fillStyle = `#${colorHex.toString(16).padStart(6, '0')}`; ctx.fillRect(8, 8, 144, 20);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 60px "Bowlby One", "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`#${number}`, 80, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = createMatteMaterial(0xffffff, { map: tex, unlit: true });
  NUMBER_PLATE_CACHE.set(key, mat);
  return mat;
}

function getSpinStarMaterial() {
  if (sharedSpinStarMat) return sharedSpinStarMat;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const drawStar = (outerR, innerR, fill) => {
    ctx.beginPath();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2, r = i % 2 === 0 ? outerR : innerR;
      const px = 128 + Math.cos(a) * r * 1.32, py = 80 + Math.sin(a) * r * 0.78;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  drawStar(92, 62, PALETTE.ink); drawStar(84, 54, PALETTE.tomato); drawStar(64, 42, PALETTE.mustard);
  ctx.font = '900 48px "Bowlby One", "Arial Black", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.ink; ctx.fillText('SPIN!', 130, 84);
  ctx.fillStyle = PALETTE.paper; ctx.fillText('SPIN!', 128, 81);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedSpinStarMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  return sharedSpinStarMat;
}

const chassisGeoCache = new Map();
const shopperGeoCache = new Map();
let sharedAxleGeo = null;
let sharedPlateGeo = null;

function getCachedChassisGeo(colorHex) {
  if (!chassisGeoCache.has(colorHex)) {
    chassisGeoCache.set(colorHex, buildCartChassisGeometry(colorHex));
  }
  return chassisGeoCache.get(colorHex);
}

function getCachedAxleGeo() {
  if (!sharedAxleGeo) sharedAxleGeo = buildAxleGeometry();
  return sharedAxleGeo;
}

function getCachedPlateGeo() {
  if (!sharedPlateGeo) sharedPlateGeo = new THREE.PlaneGeometry(0.68, 0.46);
  return sharedPlateGeo;
}

function getCachedShopperGeo(racerSpec) {
  const key = `${racerSpec.id}_${racerSpec.hatStyle}_${racerSpec.hatHex}`;
  if (!shopperGeoCache.has(key)) {
    shopperGeoCache.set(key, buildShopperGeometry(racerSpec));
  }
  return shopperGeoCache.get(key);
}

export function createCartRig(racerSpec) {
  const group = new THREE.Group();
  group.name = `cart_${racerSpec.id}`;
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot, createGroundShadow(CART.width + 0.35, CART.length + 0.35));

  const chassisMesh = new THREE.Mesh(getCachedChassisGeo(racerSpec.colorHex), getVertexColorMatteMaterial());
  addInkOutline(chassisMesh, 0.028);
  bodyPivot.add(chassisMesh);

  const axleGeo = getCachedAxleGeo();
  const frontAxle = new THREE.Mesh(axleGeo, getVertexColorMatteMaterial());
  frontAxle.position.set(0, 0.3, 0.86);
  addInkOutline(frontAxle, 0.028);
  const rearAxle = new THREE.Mesh(axleGeo, getVertexColorMatteMaterial());
  rearAxle.position.set(0, 0.3, -0.86);
  addInkOutline(rearAxle, 0.028);
  group.add(frontAxle, rearAxle);
  const wheelMeshes = [frontAxle, rearAxle];

  const numberPlate = new THREE.Mesh(
    getCachedPlateGeo(),
    getNumberPlateMaterial(racerSpec.number, racerSpec.colorHex)
  );
  numberPlate.position.set(0, 0.72, -1.29);
  numberPlate.rotation.y = Math.PI;
  numberPlate.userData.noOutline = true;
  bodyPivot.add(numberPlate);

  const shopperGroup = new THREE.Group();
  shopperGroup.position.set(0, 0.9, 0.56);
  const shopperMesh = new THREE.Mesh(getCachedShopperGeo(racerSpec), getVertexColorMatteMaterial());
  addInkOutline(shopperMesh, 0.028);
  shopperGroup.add(shopperMesh);
  bodyPivot.add(shopperGroup);

  const basketGroup = new THREE.Group();
  basketGroup.position.set(0, 0.56, -0.52);
  bodyPivot.add(basketGroup);

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0, 0.52, -1.72);
  shieldGroup.rotation.y = Math.PI;
  shieldGroup.add(createHazardMesh('tv'));
  shieldGroup.visible = false;
  bodyPivot.add(shieldGroup);

  const spinStar = new THREE.Sprite(getSpinStarMaterial());
  spinStar.position.set(0, 2.75, 0);
  spinStar.scale.set(2.3, 1.45, 1);
  spinStar.visible = false;
  spinStar.userData.noOutline = true;
  group.add(spinStar);

  const meshPoolByKey = new Map();
  const activeEntries = [];
  let lastStackSig = '', lastItemCount = 0, bounceTimer = 0, shieldBobTime = 0, prevHeading = 0, smoothLean = 0;

  function syncBasketStack(items) {
    let sig = '';
    for (let i = 0; i < items.length; i++) sig += `${items[i].uid || items[i].goodId}${items[i].golden ? '*' : ''}|`;
    if (sig === lastStackSig) return;
    lastStackSig = sig;
    if (items.length > lastItemCount) bounceTimer = 0.26;
    lastItemCount = items.length;

    while (activeEntries.length > 0) {
      const entry = activeEntries.pop();
      entry.mesh.visible = false;
      const pool = meshPoolByKey.get(entry.key) ?? [];
      pool.push(entry.mesh);
      meshPoolByKey.set(entry.key, pool);
    }

    const count = Math.min(items.length, STACK_SLOTS.length);
    for (let i = 0; i < count; i++) {
      const item = items[i], key = `${item.goodId}:${item.golden ? 1 : 0}`;
      const pool = meshPoolByKey.get(key);
      let mesh;
      if (pool && pool.length > 0) { mesh = pool.pop(); mesh.visible = true; }
      else { mesh = createGoodMesh(item.goodId, { golden: Boolean(item.golden), withPriceTag: false, scale: 0.92 }); basketGroup.add(mesh); }
      const slot = STACK_SLOTS[i];
      mesh.position.set(slot.x, slot.y, slot.z);
      mesh.rotation.set(0, slot.ry, slot.rz);
      activeEntries.push({ key, mesh });
    }
  }

  function updateVisuals(racerState, dt = 1 / 60) {
    if (!racerState) return;
    const safeDt = Math.min(0.1, Math.max(0, dt));
    const heading = racerState.heading ?? 0;
    group.position.set(racerState.x ?? 0, 0, racerState.z ?? 0);
    group.rotation.y = heading - (racerState.drift?.visualSlipRad ?? 0) + (racerState.spinVisualAngle ?? 0);

    const wheelDelta = ((racerState.speed ?? 0) * safeDt) / 0.3;
    frontAxle.rotation.x += wheelDelta;
    rearAxle.rotation.x += wheelDelta;

    let dHeading = heading - prevHeading;
    while (dHeading > Math.PI) dHeading -= Math.PI * 2;
    while (dHeading < -Math.PI) dHeading += Math.PI * 2;
    prevHeading = heading;

    const driftLean = racerState.drift?.active ? -racerState.drift.direction * 0.2 : 0;
    const targetLean = Math.max(-0.28, Math.min(0.28, (safeDt > 1e-4 ? dHeading / safeDt : 0) * 0.08 + driftLean));
    smoothLean += (targetLean - smoothLean) * Math.min(1, safeDt * 12);
    shopperGroup.rotation.z = smoothLean;
    bodyPivot.rotation.z = smoothLean * 0.28;

    syncBasketStack(racerState.basket?.items ?? []);
    if (bounceTimer > 0) {
      bounceTimer = Math.max(0, bounceTimer - safeDt);
      const t = bounceTimer / 0.26, sq = Math.sin(t * Math.PI * 2) * 0.12 * t;
      basketGroup.scale.set(1 + sq, 1 - sq * 1.15, 1 + sq);
    } else {
      basketGroup.scale.set(1, 1, 1);
    }

    shieldGroup.visible = Boolean(racerState.shieldActive);
    if (shieldGroup.visible) { shieldBobTime += safeDt * 6; shieldGroup.position.y = 0.52 + Math.sin(shieldBobTime) * 0.04; }

    const spinning = (racerState.spinTimer ?? 0) > 0;
    spinStar.visible = spinning;
    if (spinning) {
      const pulse = 1 + Math.sin(racerState.spinTimer * 26) * 0.14;
      spinStar.scale.set(2.3 * pulse, 1.45 * pulse, 1);
      spinStar.material.rotation = Math.sin(racerState.spinTimer * 18) * 0.18;
    }
  }

  return { group, basketGroup, shieldGroup, wheelMeshes, shopperGroup, numberPlate, spinStar, updateVisuals };
}
