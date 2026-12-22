// Procedural 1970s chunky supermarket goods & thrown hazard meshes.
// Every good is <=3 colors, low-poly, 40px-readable, grounded at y=0, with ink outline.

import * as THREE from 'three';
import { GOODS_CATALOG, GOLDEN_GOOD_MULTIPLIER, HEX, PALETTE } from './tuning.js';
import {
  addInkOutline,
  createGroundShadow,
  createMatteMaterial,
  getVertexColorMatteMaterial,
  mergeColoredParts,
} from './ink-outline.js';

const GOOD_GEO_CACHE = new Map();
const HAZARD_GEO_CACHE = new Map();
const MELON_TEX_CACHE = new Map();
const PRICE_TAG_MAT_CACHE = new Map();
let oilHazardMats = null;
let flourHazardMat = null;

function buildTvGeometry() {
  const parts = [
    // Dark wood cabinet body
    { geo: new THREE.BoxGeometry(0.72, 0.52, 0.5), colorHex: HEX.wood, pos: [0, 0.28, 0] },
    // Short stubby feet
    { geo: new THREE.BoxGeometry(0.12, 0.06, 0.36), colorHex: HEX.ink, pos: [-0.25, 0.03, 0] },
    { geo: new THREE.BoxGeometry(0.12, 0.06, 0.36), colorHex: HEX.ink, pos: [0.25, 0.03, 0] },
    // Recessed dark bezel + bold teal CRT screen face
    { geo: new THREE.BoxGeometry(0.48, 0.38, 0.05), colorHex: HEX.ink, pos: [-0.07, 0.29, 0.24] },
    { geo: new THREE.BoxGeometry(0.42, 0.32, 0.05), colorHex: HEX.teal, pos: [-0.07, 0.29, 0.26] },
    // Matte paper retro corner shine bar on screen
    { geo: new THREE.BoxGeometry(0.11, 0.04, 0.03), colorHex: HEX.paper, pos: [-0.18, 0.38, 0.28], rot: [0, 0, 0.45] },
    // Two chunky mustard tuning knobs on right front
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8), colorHex: HEX.mustard, pos: [0.25, 0.37, 0.26], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.055, 0.055, 0.06, 8), colorHex: HEX.mustard, pos: [0.25, 0.22, 0.26], rot: [Math.PI * 0.5, 0, 0] },
    // Antenna base & TWO V-shaped bunny-ear antennas
    { geo: new THREE.BoxGeometry(0.2, 0.06, 0.14), colorHex: HEX.ink, pos: [0, 0.56, 0] },
    { geo: new THREE.CylinderGeometry(0.018, 0.024, 0.44, 6), colorHex: HEX.ink, pos: [-0.13, 0.74, 0], rot: [0, 0, 0.48] },
    { geo: new THREE.CylinderGeometry(0.018, 0.024, 0.44, 6), colorHex: HEX.ink, pos: [0.13, 0.74, 0], rot: [0, 0, -0.48] },
    { geo: new THREE.SphereGeometry(0.042, 6, 5), colorHex: HEX.mustard, pos: [-0.23, 0.93, 0] },
    { geo: new THREE.SphereGeometry(0.042, 6, 5), colorHex: HEX.mustard, pos: [0.23, 0.93, 0] },
  ];
  return mergeColoredParts(parts);
}

function buildSodaGeometry() {
  const parts = [
    // Tomato-red 6-pack carton base
    { geo: new THREE.BoxGeometry(0.62, 0.28, 0.44), colorHex: HEX.tomato, pos: [0, 0.14, 0] },
    // Cream-paper horizontal racing stripe band
    { geo: new THREE.BoxGeometry(0.635, 0.09, 0.455), colorHex: HEX.paper, pos: [0, 0.15, 0] },
    // Center carry handle divider
    { geo: new THREE.BoxGeometry(0.56, 0.18, 0.05), colorHex: HEX.tomato, pos: [0, 0.34, 0] },
  ];
  // 6 chunky bottle necks + paper-cream caps poking out top
  const xs = [-0.19, 0, 0.19];
  const zs = [-0.11, 0.11];
  for (const x of xs) {
    for (const z of zs) {
      parts.push(
        { geo: new THREE.CylinderGeometry(0.05, 0.072, 0.16, 7), colorHex: HEX.wood, pos: [x, 0.34, z] },
        { geo: new THREE.CylinderGeometry(0.056, 0.056, 0.045, 7), colorHex: HEX.paper, pos: [x, 0.43, z] }
      );
    }
  }
  return mergeColoredParts(parts);
}

function buildOilGeometry() {
  const parts = [
    // Tall mustard jug body + tapered shoulder
    { geo: new THREE.BoxGeometry(0.36, 0.38, 0.3), colorHex: HEX.mustard, pos: [0, 0.19, 0] },
    { geo: new THREE.BoxGeometry(0.28, 0.11, 0.24), colorHex: HEX.mustard, pos: [-0.02, 0.42, 0] },
    // Tomato-red front/back label band + paper inner stripe
    { geo: new THREE.BoxGeometry(0.38, 0.16, 0.32), colorHex: HEX.tomato, pos: [0, 0.2, 0] },
    { geo: new THREE.BoxGeometry(0.39, 0.06, 0.33), colorHex: HEX.paper, pos: [0, 0.2, 0] },
    // Neck + tomato-red cap
    { geo: new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8), colorHex: HEX.mustard, pos: [-0.04, 0.5, 0] },
    { geo: new THREE.CylinderGeometry(0.072, 0.072, 0.075, 8), colorHex: HEX.tomato, pos: [-0.04, 0.56, 0] },
    // Chunky side loop handle
    { geo: new THREE.BoxGeometry(0.13, 0.055, 0.08), colorHex: HEX.mustard, pos: [0.19, 0.41, 0] },
    { geo: new THREE.BoxGeometry(0.13, 0.055, 0.08), colorHex: HEX.mustard, pos: [0.19, 0.17, 0] },
    { geo: new THREE.BoxGeometry(0.065, 0.29, 0.08), colorHex: HEX.mustard, pos: [0.24, 0.29, 0] },
  ];
  return mergeColoredParts(parts);
}

function buildTpGeometry() {
  const parts = [
    // Chunky paper-white roll body
    { geo: new THREE.CylinderGeometry(0.21, 0.21, 0.34, 12), colorHex: HEX.paper, pos: [0, 0.17, 0] },
    // Bold teal wrapper stripe around middle
    { geo: new THREE.CylinderGeometry(0.216, 0.216, 0.1, 12), colorHex: HEX.teal, pos: [0, 0.17, 0] },
    // Teal cardboard center core visible top & bottom
    { geo: new THREE.CylinderGeometry(0.075, 0.075, 0.352, 10), colorHex: HEX.teal, pos: [0, 0.17, 0] },
    { geo: new THREE.CylinderGeometry(0.045, 0.045, 0.36, 8), colorHex: HEX.ink, pos: [0, 0.17, 0] },
    // Loose hanging paper sheet tab on side
    { geo: new THREE.BoxGeometry(0.04, 0.3, 0.14), colorHex: HEX.paper, pos: [0.21, 0.16, 0.08], rot: [0, 0.32, 0] },
  ];
  return mergeColoredParts(parts);
}

function buildTurkeyGeometry() {
  const parts = [
    // Foam supermarket tray in pale frost blue
    { geo: new THREE.BoxGeometry(0.66, 0.07, 0.52), colorHex: HEX.frostGlow, pos: [0, 0.035, 0] },
    // Plump frosted bird body
    { geo: new THREE.BoxGeometry(0.48, 0.3, 0.36), colorHex: HEX.paper, pos: [-0.03, 0.21, 0] },
    { geo: new THREE.BoxGeometry(0.4, 0.1, 0.3), colorHex: HEX.frostFloorA, pos: [-0.03, 0.38, 0] },
    // Two chunky drumsticks poking out rear
    { geo: new THREE.CylinderGeometry(0.065, 0.08, 0.26, 7), colorHex: HEX.paperLight, pos: [0.24, 0.24, -0.11], rot: [0, 0, -1.1] },
    { geo: new THREE.CylinderGeometry(0.065, 0.08, 0.26, 7), colorHex: HEX.paperLight, pos: [0.24, 0.24, 0.11], rot: [0, 0, -1.1] },
    // Red butcher twine tie around middle
    { geo: new THREE.BoxGeometry(0.1, 0.32, 0.38), colorHex: HEX.tomato, pos: [-0.03, 0.21, 0] },
  ];
  return mergeColoredParts(parts);
}

function buildFlourGeometry() {
  const parts = [
    // Plump cream paper flour sack
    { geo: new THREE.BoxGeometry(0.44, 0.44, 0.3), colorHex: HEX.paper, pos: [0, 0.22, 0] },
    // Folded top paper crest
    { geo: new THREE.BoxGeometry(0.42, 0.09, 0.14), colorHex: HEX.paperLight, pos: [0, 0.47, 0] },
    // Bold tomato-red & mustard 70s label band
    { geo: new THREE.BoxGeometry(0.46, 0.16, 0.32), colorHex: HEX.tomato, pos: [0, 0.24, 0] },
    { geo: new THREE.BoxGeometry(0.47, 0.06, 0.33), colorHex: HEX.mustard, pos: [0, 0.24, 0] },
  ];
  return mergeColoredParts(parts);
}

function getMelonTexture(golden) {
  const key = golden ? 'gold' : 'green';
  if (MELON_TEX_CACHE.has(key)) return MELON_TEX_CACHE.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = golden ? PALETTE.gold : PALETTE.avocado;
  ctx.fillRect(0, 0, 128, 64);

  // Bold dark-brown jagged melon stripes
  ctx.fillStyle = PALETTE.ink;
  for (let i = 0; i < 6; i++) {
    const cx = (i + 0.5) * (128 / 6);
    ctx.beginPath();
    ctx.moveTo(cx - 5, 0);
    ctx.lineTo(cx + 5, 0);
    for (let y = 8; y <= 64; y += 8) {
      const jag = (y / 8) % 2 === 0 ? 4 : -4;
      ctx.lineTo(cx + 5 + jag, y);
    }
    for (let y = 64; y >= 0; y -= 8) {
      const jag = (y / 8) % 2 === 0 ? 4 : -4;
      ctx.lineTo(cx - 5 + jag, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  MELON_TEX_CACHE.set(key, tex);
  return tex;
}

function getCachedGoodGeometry(goodId) {
  if (GOOD_GEO_CACHE.has(goodId)) return GOOD_GEO_CACHE.get(goodId);
  let geo = null;
  if (goodId === 'tv') geo = buildTvGeometry();
  else if (goodId === 'soda') geo = buildSodaGeometry();
  else if (goodId === 'oil') geo = buildOilGeometry();
  else if (goodId === 'tp') geo = buildTpGeometry();
  else if (goodId === 'turkey') geo = buildTurkeyGeometry();
  else if (goodId === 'flour') geo = buildFlourGeometry();
  else if (goodId === 'watermelon') {
    geo = new THREE.SphereGeometry(0.28, 12, 8);
    geo.scale(1.18, 0.88, 0.98);
    geo.translate(0, 0.25, 0);
  } else {
    geo = buildTpGeometry();
  }
  GOOD_GEO_CACHE.set(goodId, geo);
  return geo;
}

function getPriceTagMaterial(goodId, golden) {
  const key = `${goodId}:${golden ? 1 : 0}`;
  if (PRICE_TAG_MAT_CACHE.has(key)) return PRICE_TAG_MAT_CACHE.get(key);

  const spec = GOODS_CATALOG[goodId] ?? GOODS_CATALOG.tp;
  const price = golden ? spec.price * GOLDEN_GOOD_MULTIPLIER : spec.price;
  const label = golden ? `$${price} ★` : `$${price}`;

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');

  // 70s rounded-corner supermarket sticker badge
  const bg = golden
    ? PALETTE.gold
    : spec.tier === 'red'
      ? PALETTE.tomato
      : spec.tier === 'yellow'
        ? PALETTE.mustard
        : PALETTE.paper;
  const fg = golden || spec.tier !== 'red' ? PALETTE.ink : PALETTE.paper;

  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(6, 10, 148, 68);
  ctx.fillStyle = bg;
  ctx.fillRect(12, 16, 136, 56);
  ctx.strokeStyle = PALETTE.paper;
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 20, 128, 48);

  ctx.fillStyle = fg;
  ctx.font = '900 40px "Barlow Condensed", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 80, 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  PRICE_TAG_MAT_CACHE.set(key, mat);
  return mat;
}

export function createGoodMesh(goodId, { golden = false, withPriceTag = false, scale = 1 } = {}) {
  const spec = GOODS_CATALOG[goodId] ?? GOODS_CATALOG.tp;
  const group = new THREE.Group();
  group.name = `good_${goodId}${golden ? '_gold' : ''}`;

  const geo = getCachedGoodGeometry(goodId);
  let bodyMesh;
  if (goodId === 'watermelon') {
    const melonMat = createMatteMaterial(0xffffff, {
      map: getMelonTexture(golden),
      flatShading: true,
    });
    bodyMesh = new THREE.Mesh(geo, melonMat);
    addInkOutline(bodyMesh, 0.028);
    group.add(bodyMesh);
  } else {
    bodyMesh = new THREE.Mesh(geo, getVertexColorMatteMaterial());
    addInkOutline(bodyMesh, 0.026);
    group.add(bodyMesh);
  }

  if (withPriceTag) {
    const sprite = new THREE.Sprite(getPriceTagMaterial(goodId, golden));
    const topY = goodId === 'tv' ? 1.24 : (spec.dims[1] ?? 0.5) + 0.44;
    sprite.position.set(0, topY, 0);
    sprite.scale.set(golden ? 1.32 : 1.05, golden ? 0.72 : 0.58, 1);
    sprite.userData.noOutline = true;
    group.add(sprite);
  }

  if (scale !== 1) group.scale.setScalar(scale);
  group.userData = { goodId: spec.id, golden: Boolean(golden), dims: spec.dims };
  return group;
}

export function createHazardMesh(kind) {
  const group = new THREE.Group();
  group.name = `hazard_${kind}`;

  if (kind === 'watermelon' || kind === 'turkey') {
    const item = createGoodMesh(kind, { scale: 1.2 });
    item.position.y = 0.04;
    group.add(item);
    group.add(createGroundShadow(0.9, 0.9));
    return group;
  }

  if (kind === 'flour') {
    if (!flourHazardMat) {
      flourHazardMat = createMatteMaterial(HEX.paper, {
        unlit: true,
        transparent: true,
        opacity: 0.78,
      });
    }
    if (!HAZARD_GEO_CACHE.has('flour-puff')) {
      HAZARD_GEO_CACHE.set('flour-puff', new THREE.IcosahedronGeometry(0.95, 1));
    }
    const puffGeo = HAZARD_GEO_CACHE.get('flour-puff');
    const offsets = [
      [0, 0.75, 0, 1.35],
      [-1.0, 0.58, 0.55, 0.95],
      [1.05, 0.62, -0.45, 1.0],
      [0.25, 0.55, 0.95, 0.85],
    ];
    for (const [ox, oy, oz, sc] of offsets) {
      const m = new THREE.Mesh(puffGeo, flourHazardMat);
      m.position.set(ox, oy, oz);
      m.scale.set(sc, sc * 0.75, sc);
      m.userData.noOutline = true;
      group.add(m);
    }
    return group;
  }

  if (kind === 'oil') {
    if (!oilHazardMats) {
      oilHazardMats = {
        puddleMat: createMatteMaterial(HEX.mustard, {
          unlit: true,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
        innerMat: createMatteMaterial(HEX.wood, {
          unlit: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
        rimMat: createMatteMaterial(HEX.ink, {
          unlit: true,
          polygonOffset: true,
          polygonOffsetFactor: 0,
          polygonOffsetUnits: 0,
        }),
      };
    }
    const { puddleMat, innerMat, rimMat } = oilHazardMats;
    if (!HAZARD_GEO_CACHE.has('oil-ring')) {
      const g = new THREE.CircleGeometry(1.18, 14);
      g.rotateX(-Math.PI * 0.5);
      HAZARD_GEO_CACHE.set('oil-ring', g);
    }
    const ringGeo = HAZARD_GEO_CACHE.get('oil-ring');
    const rim = new THREE.Mesh(ringGeo, rimMat);
    rim.position.y = 0.032;
    rim.scale.set(1.08, 1, 0.9);
    rim.userData.noOutline = true;

    const main = new THREE.Mesh(ringGeo, puddleMat);
    main.position.y = 0.038;
    main.scale.set(1.0, 1, 0.82);
    main.userData.noOutline = true;

    const lobe = new THREE.Mesh(ringGeo, puddleMat);
    lobe.position.set(0.55, 0.038, 0.25);
    lobe.scale.set(0.52, 1, 0.45);
    lobe.userData.noOutline = true;

    const core = new THREE.Mesh(ringGeo, innerMat);
    core.position.set(-0.15, 0.044, -0.08);
    core.scale.set(0.58, 1, 0.48);
    core.userData.noOutline = true;

    group.add(rim, main, lobe, core);
    return group;
  }

  if (kind === 'tp') {
    if (!HAZARD_GEO_CACHE.has('tp-ribbon')) {
      const parts = [];
      for (let i = 0; i < 6; i++) {
        const z = -1.25 + i * 0.46;
        const x = Math.sin(i * 1.2) * 0.22;
        parts.push(
          { geo: new THREE.BoxGeometry(0.46, 0.025, 0.48), colorHex: HEX.paper, pos: [x, 0.04, z], rot: [0, Math.cos(i) * 0.2, 0] },
          { geo: new THREE.BoxGeometry(0.47, 0.03, 0.05), colorHex: HEX.teal, pos: [x, 0.045, z + 0.18], rot: [0, Math.cos(i) * 0.2, 0] }
        );
      }
      HAZARD_GEO_CACHE.set('tp-ribbon', mergeColoredParts(parts));
    }
    const ribbon = new THREE.Mesh(HAZARD_GEO_CACHE.get('tp-ribbon'), getVertexColorMatteMaterial());
    ribbon.userData.noOutline = true;
    const roll = createGoodMesh('tp', { scale: 0.78 });
    roll.position.set(0.15, 0.18, 1.38);
    roll.rotation.set(0, 0.4, Math.PI * 0.5);
    group.add(ribbon, roll);
    return group;
  }

  if (kind === 'tv') {
    const tv = createGoodMesh('tv', { scale: 1.05 });
    if (!HAZARD_GEO_CACHE.has('tv-brackets')) {
      HAZARD_GEO_CACHE.set(
        'tv-brackets',
        mergeColoredParts([
          { geo: new THREE.BoxGeometry(0.1, 0.14, 0.26), colorHex: HEX.mustard, pos: [-0.26, 0.22, -0.28] },
          { geo: new THREE.BoxGeometry(0.1, 0.14, 0.26), colorHex: HEX.mustard, pos: [0.26, 0.22, -0.28] },
        ])
      );
    }
    const brackets = new THREE.Mesh(HAZARD_GEO_CACHE.get('tv-brackets'), getVertexColorMatteMaterial());
    addInkOutline(brackets, 0.024);
    group.add(tv, brackets);
    return group;
  }

  return createGoodMesh('watermelon');
}
