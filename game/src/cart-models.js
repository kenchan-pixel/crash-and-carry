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
import { createAnimatedShopperRig } from './shopper-animation.js';

const NUMBER_PLATE_CACHE = new Map();
let sharedSpinStarMat = null;

const box = (w, h, d, colorHex, pos, rot) => ({ geo: new THREE.BoxGeometry(w, h, d), colorHex, pos, rot });
const cyl = (rt, rb, h, seg, colorHex, pos, rot) => ({ geo: new THREE.CylinderGeometry(rt, rb, h, seg), colorHex, pos, rot });

function mergeAndDispose(parts) {
  const merged = mergeColoredParts(parts);
  for (const part of parts) part.geo.dispose();
  return merged;
}

// 23 deterministic stack slots: first 4 goods visibly pile ABOVE the basket rim
// (y = 0.25, 0.62, 1.02, 1.38) so LOAD 10..20 reads unmistakably even at 250px width.
const STACK_SLOTS = Object.freeze([
  { x: -0.14, y: 0.25, z: -0.1, ry: 0.16, rz: 0.03 },
  { x: 0.14, y: 0.62, z: 0.08, ry: -0.22, rz: -0.04 },
  { x: -0.06, y: 1.02, z: -0.04, ry: 0.26, rz: 0.05 },
  { x: 0.1, y: 1.38, z: 0.04, ry: -0.28, rz: -0.06 },
  { x: -0.26, y: 0.28, z: 0.2, ry: -0.18, rz: 0.03 },
  { x: 0.26, y: 0.28, z: -0.22, ry: 0.2, rz: -0.03 },
  { x: -0.24, y: 0.66, z: 0.16, ry: 0.24, rz: 0.05 },
  { x: 0.24, y: 0.66, z: -0.18, ry: -0.2, rz: -0.05 },
  { x: -0.2, y: 1.06, z: 0.14, ry: -0.25, rz: 0.06 },
  { x: 0.2, y: 1.06, z: -0.14, ry: 0.22, rz: -0.06 },
  { x: -0.16, y: 1.42, z: -0.1, ry: 0.18, rz: 0.07 },
  { x: 0.16, y: 1.46, z: 0.1, ry: -0.24, rz: -0.07 },
  { x: 0, y: 1.76, z: -0.02, ry: 0.14, rz: 0.06 },
  { x: -0.14, y: 2.08, z: 0.06, ry: -0.22, rz: -0.07 },
  { x: 0.14, y: 2.12, z: -0.06, ry: 0.24, rz: 0.07 },
  { x: 0, y: 2.42, z: 0, ry: -0.16, rz: -0.06 },
  { x: -0.1, y: 2.74, z: -0.04, ry: 0.2, rz: 0.06 },
  { x: 0.1, y: 2.78, z: 0.04, ry: -0.2, rz: -0.06 },
  { x: 0, y: 3.08, z: 0, ry: 0.18, rz: 0.05 },
  { x: 0, y: 3.4, z: 0, ry: -0.22, rz: -0.05 },
  { x: 0, y: 3.72, z: 0, ry: 0.16, rz: 0.05 },
  { x: 0, y: 4.04, z: 0, ry: -0.18, rz: -0.05 },
  { x: 0, y: 4.36, z: 0, ry: 0.22, rz: 0.04 },
]);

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
  return mergeAndDispose(parts);
}

function buildBasketExtensionGeometry(colorHex, basketLevel) {
  const extH = 0.24 + (basketLevel - 1) * 0.09;
  const topY = 1.26 + extH;
  const midY = 1.26 + extH * 0.5;
  const capHex = basketLevel >= 2 ? HEX.mustard : colorHex;
  const parts = [
    // Upper extended perimeter rails
    box(1.52, 0.085, 0.085, colorHex, [0, topY, -1.28]),
    box(1.52, 0.085, 0.085, colorHex, [0, topY, 0.24]),
    box(0.085, 0.085, 1.58, colorHex, [-0.73, topY, -0.52]),
    box(0.085, 0.085, 1.58, colorHex, [0.73, topY, -0.52]),
    // Corner upright posts & chunky corner caps
    cyl(0.045, 0.045, extH, 6, colorHex, [-0.72, midY, -1.28]),
    cyl(0.045, 0.045, extH, 6, colorHex, [0.72, midY, -1.28]),
    cyl(0.045, 0.045, extH, 6, colorHex, [-0.72, midY, 0.24]),
    cyl(0.045, 0.045, extH, 6, colorHex, [0.72, midY, 0.24]),
    box(0.13, 0.11, 0.13, capHex, [-0.73, topY, -1.28]),
    box(0.13, 0.11, 0.13, capHex, [0.73, topY, -1.28]),
    box(0.13, 0.11, 0.13, capHex, [-0.73, topY, 0.24]),
    box(0.13, 0.11, 0.13, capHex, [0.73, topY, 0.24]),
  ];
  for (let i = 0; i < 4; i++) {
    const z = -1.04 + i * 0.36;
    parts.push(
      box(0.038, extH, 0.038, HEX.ink, [-0.73, midY, z]),
      box(0.038, extH, 0.038, HEX.ink, [0.73, midY, z])
    );
  }
  for (let i = 0; i < 3; i++) {
    const x = -0.38 + i * 0.38;
    parts.push(
      box(0.038, extH, 0.038, HEX.ink, [x, midY, -1.28]),
      box(0.038, extH, 0.038, HEX.ink, [x, midY, 0.24])
    );
  }
  return mergeAndDispose(parts);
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
  return mergeAndDispose(parts);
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
const basketExtGeoCache = new Map();
let sharedAxleGeo = null;
let sharedPlateGeo = null;

function getCachedChassisGeo(colorHex) {
  if (!chassisGeoCache.has(colorHex)) {
    chassisGeoCache.set(colorHex, buildCartChassisGeometry(colorHex));
  }
  return chassisGeoCache.get(colorHex);
}

function getCachedBasketExtGeo(colorHex, basketLevel) {
  const key = `${colorHex}_${basketLevel}`;
  if (!basketExtGeoCache.has(key)) {
    basketExtGeoCache.set(key, buildBasketExtensionGeometry(colorHex, basketLevel));
  }
  return basketExtGeoCache.get(key);
}

function getCachedAxleGeo() {
  if (!sharedAxleGeo) sharedAxleGeo = buildAxleGeometry();
  return sharedAxleGeo;
}

function getCachedPlateGeo() {
  if (!sharedPlateGeo) sharedPlateGeo = new THREE.PlaneGeometry(0.68, 0.46);
  return sharedPlateGeo;
}

function clampLevel(raw) {
  return Math.max(0, Math.min(3, Math.floor(Number(raw) || 0)));
}

export function createCartRig(racerSpec, upgrades = {}) {
  const wheelsLevel = clampLevel(upgrades?.wheels ?? upgrades?.wheelsLevel);
  const basketLevel = clampLevel(upgrades?.basket ?? upgrades?.basketLevel);

  const group = new THREE.Group();
  group.name = `cart_${racerSpec.id}`;
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot, createGroundShadow(CART.width + 0.35, CART.length + 0.35));

  const chassisMesh = new THREE.Mesh(getCachedChassisGeo(racerSpec.colorHex), getVertexColorMatteMaterial());
  addInkOutline(chassisMesh, 0.028);
  bodyPivot.add(chassisMesh);

  if (basketLevel >= 1) {
    const extMesh = new THREE.Mesh(getCachedBasketExtGeo(racerSpec.colorHex, basketLevel), getVertexColorMatteMaterial());
    extMesh.name = 'basket_extension';
    addInkOutline(extMesh, 0.026);
    bodyPivot.add(extMesh);
  }

  const axleGeo = getCachedAxleGeo();
  const frontAxle = new THREE.Mesh(axleGeo, getVertexColorMatteMaterial());
  frontAxle.position.set(0, 0.3, 0.86);
  addInkOutline(frontAxle, 0.028);
  const rearAxle = new THREE.Mesh(axleGeo, getVertexColorMatteMaterial());
  rearAxle.position.set(0, 0.3, -0.86);
  addInkOutline(rearAxle, 0.028);
  if (wheelsLevel >= 2) {
    frontAxle.scale.x = 1.25;
    rearAxle.scale.x = 1.25;
  }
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

  const shopperRig = createAnimatedShopperRig(racerSpec, upgrades);
  const shopperGroup = shopperRig.group;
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
      else { mesh = createGoodMesh(item.goodId, { golden: Boolean(item.golden), withPriceTag: false, scale: 0.96 }); basketGroup.add(mesh); }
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
    bodyPivot.rotation.z = smoothLean * 0.28;
    shopperRig.updatePose(racerState, safeDt);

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

  return { group, basketGroup, shieldGroup, wheelMeshes, shopperGroup, shopperRig, numberPlate, spinStar, updateVisuals };
}
