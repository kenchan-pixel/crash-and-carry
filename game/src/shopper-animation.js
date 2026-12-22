// Articulated 1970s chunky shopper rig with cached geometries, visible gear upgrades
// (sneakers & gloves), all 8 distinct hat styles, and 4 push-start / driving poses.

import * as THREE from 'three';
import { HEX } from './tuning.js';
import { addInkOutline, getVertexColorMatteMaterial, mergeColoredParts } from './ink-outline.js';

const TORSO_HEAD_GEO_CACHE = new Map();
const ARM_GEO_CACHE = new Map();
const LEG_GEO_CACHE = new Map();

const DEG = Math.PI / 180;
const STAND_HOLD_POS = [-0.78, 0, -1.32];
const PUSHING_POS = [-0.82, 0, -1.38];
const VAULT_START_POS = [-0.82, 0.4, -1.2];
const SEATED_POS = [0, 0.9, 0.56];
const VAULT_DURATION = 0.35;

const box = (w, h, d, colorHex, pos, rot) => ({ geo: new THREE.BoxGeometry(w, h, d), colorHex, pos, rot });
const cyl = (rt, rb, h, seg, colorHex, pos, rot) => ({ geo: new THREE.CylinderGeometry(rt, rb, h, seg), colorHex, pos, rot });
const sph = (r, ws, hs, colorHex, pos, phiLen, thetaLen) => ({
  geo: new THREE.SphereGeometry(r, ws, hs, 0, phiLen ?? Math.PI * 2, 0, thetaLen ?? Math.PI), colorHex, pos,
});

function mergeAndDispose(parts) {
  const merged = mergeColoredParts(parts);
  for (const part of parts) part.geo.dispose();
  return merged;
}

const clampLevel = (raw) => Math.max(0, Math.min(3, Math.floor(Number(raw) || 0)));

function buildHatParts(hatStyle, hatHex, colorHex) {
  if (hatStyle === 'cap') {
    return [sph(0.28, 10, 7, hatHex, [0, 0.98, 0], Math.PI * 2, Math.PI * 0.55), box(0.38, 0.06, 0.32, hatHex, [0, 0.99, 0.24], [0.12, 0, 0]), sph(0.06, 6, 5, HEX.paper, [0, 1.26, 0])];
  }
  if (hatStyle === 'sunhat') {
    return [cyl(0.54, 0.56, 0.06, 12, hatHex, [0, 1.0, 0]), cyl(0.24, 0.29, 0.24, 10, hatHex, [0, 1.12, 0]), cyl(0.295, 0.295, 0.08, 10, HEX.tomato, [0, 1.06, 0])];
  }
  if (hatStyle === 'ushanka') {
    return [box(0.56, 0.32, 0.54, hatHex, [0, 1.1, -0.02]), box(0.14, 0.36, 0.26, hatHex, [-0.31, 0.86, -0.02], [0, 0, -0.14]), box(0.14, 0.36, 0.26, hatHex, [0.31, 0.86, -0.02], [0, 0, 0.14]), box(0.24, 0.14, 0.08, HEX.mustard, [0, 1.12, 0.25])];
  }
  if (hatStyle === 'visor') {
    return [cyl(0.28, 0.28, 0.12, 10, hatHex, [0, 1.0, 0]), box(0.46, 0.055, 0.34, hatHex, [0, 0.98, 0.26], [0.16, 0, 0]), sph(0.22, 8, 6, HEX.wood, [0, 1.12, -0.03])];
  }
  if (hatStyle === 'beanie') {
    return [sph(0.29, 10, 7, hatHex, [0, 0.96, 0], Math.PI * 2, Math.PI * 0.62), cyl(0.3, 0.3, 0.11, 10, HEX.paper, [0, 0.96, 0]), sph(0.12, 8, 6, HEX.mustard, [0, 1.28, 0])];
  }
  if (hatStyle === 'beret') {
    return [cyl(0.4, 0.34, 0.15, 10, hatHex, [-0.05, 1.09, 0], [0.06, 0, 0.28]), cyl(0.035, 0.035, 0.12, 6, HEX.ink, [-0.08, 1.2, 0], [0, 0, 0.28])];
  }
  // 'helmet'
  return [sph(0.32, 10, 8, hatHex, [0, 0.94, 0]), box(0.12, 0.38, 0.64, colorHex === hatHex ? HEX.tomato : colorHex, [0, 1.09, 0]), box(0.52, 0.15, 0.22, HEX.ink, [0, 0.94, 0.24])];
}

function getCachedTorsoHeadGeo({ colorHex, hatStyle, hatHex }) {
  const key = `${colorHex}_${hatStyle}_${hatHex}`;
  if (TORSO_HEAD_GEO_CACHE.has(key)) return TORSO_HEAD_GEO_CACHE.get(key);

  const parts = [
    box(0.58, 0.58, 0.4, colorHex, [0, 0.3, 0]),
    box(0.62, 0.12, 0.44, HEX.paper, [0, 0.58, 0]),
    box(0.6, 0.08, 0.42, HEX.ink, [0, 0.04, 0]),
  ];
  if (hatStyle === 'twin-caps') {
    for (const sx of [-0.23, 0.23]) {
      parts.push(
        sph(0.19, 9, 7, HEX.paperLight, [sx, 0.86, 0.02]),
        sph(0.21, 9, 6, hatHex, [sx, 0.91, 0.02], Math.PI * 2, Math.PI * 0.56),
        box(0.26, 0.05, 0.22, hatHex, [sx, 0.92, 0.19], [0.12, 0, 0]),
        box(0.05, 0.05, 0.05, HEX.ink, [sx - 0.06, 0.87, 0.19]),
        box(0.05, 0.05, 0.05, HEX.ink, [sx + 0.06, 0.87, 0.19])
      );
    }
  } else {
    parts.push(
      sph(0.26, 10, 8, HEX.paperLight, [0, 0.9, 0.02]),
      box(0.065, 0.07, 0.06, HEX.ink, [-0.09, 0.91, 0.25]),
      box(0.065, 0.07, 0.06, HEX.ink, [0.09, 0.91, 0.25]),
      ...buildHatParts(hatStyle, hatHex, colorHex)
    );
  }
  const geo = mergeAndDispose(parts);
  TORSO_HEAD_GEO_CACHE.set(key, geo);
  return geo;
}

function getCachedArmGeo(colorHex, glovesLevel) {
  const key = `${colorHex}_${glovesLevel}`;
  if (ARM_GEO_CACHE.has(key)) return ARM_GEO_CACHE.get(key);

  const parts = [box(0.16, 0.34, 0.18, colorHex, [0, -0.17, 0])];
  if (glovesLevel <= 0) {
    // Lv 0: thin paper/cream cuff & hand
    parts.push(box(0.15, 0.055, 0.16, HEX.paper, [0, -0.35, 0]), box(0.14, 0.13, 0.14, HEX.paperLight, [0, -0.43, 0]));
  } else if (glovesLevel === 1) {
    // Lv 1: reinforced paper cuff + wood-tan palm grip
    parts.push(box(0.18, 0.08, 0.19, HEX.paper, [0, -0.35, 0]), box(0.165, 0.14, 0.165, HEX.wood, [0, -0.44, 0]));
  } else if (glovesLevel === 2) {
    // Lv 2: thick wood/leather cuff + chunky grip glove
    parts.push(box(0.22, 0.045, 0.22, HEX.paper, [0, -0.31, 0]), box(0.21, 0.11, 0.21, HEX.wood, [0, -0.36, 0]), box(0.19, 0.16, 0.19, HEX.wood, [0, -0.46, 0]));
  } else {
    // Lv 3: thick wood/leather cuff + mustard knuckle strap
    parts.push(
      box(0.23, 0.055, 0.23, HEX.mustard, [0, -0.31, 0]), box(0.22, 0.12, 0.22, HEX.wood, [0, -0.37, 0]),
      box(0.2, 0.17, 0.2, HEX.wood, [0, -0.47, 0]), box(0.215, 0.05, 0.215, HEX.mustard, [0, -0.47, 0])
    );
  }
  const geo = mergeAndDispose(parts);
  ARM_GEO_CACHE.set(key, geo);
  return geo;
}

function getCachedLegGeo(sneakersLevel) {
  if (LEG_GEO_CACHE.has(sneakersLevel)) return LEG_GEO_CACHE.get(sneakersLevel);

  const parts = [box(0.2, 0.36, 0.22, HEX.rivalNavy, [0, -0.18, 0])];
  if (sneakersLevel <= 0) {
    // Lv 0: low canvas sneakers
    parts.push(box(0.19, 0.12, 0.28, HEX.paper, [0, -0.46, 0.05]), box(0.2, 0.05, 0.3, HEX.ink, [0, -0.535, 0.05]));
  } else if (sneakersLevel === 1) {
    // Lv 1: mid canvas sneakers with teal stripe
    parts.push(box(0.2, 0.16, 0.3, HEX.paper, [0, -0.44, 0.05]), box(0.21, 0.05, 0.22, HEX.teal, [0, -0.45, 0.05]), box(0.21, 0.06, 0.32, HEX.ink, [0, -0.53, 0.05]));
  } else if (sneakersLevel === 2) {
    // Lv 2: tall bright mustard high-top sneakers
    parts.push(
      box(0.23, 0.14, 0.25, HEX.mustard, [0, -0.36, 0.01]), box(0.22, 0.14, 0.34, HEX.mustard, [0, -0.46, 0.06]),
      box(0.16, 0.1, 0.12, HEX.paper, [0, -0.35, 0.1]), box(0.23, 0.08, 0.1, HEX.paper, [0, -0.48, 0.19]),
      box(0.24, 0.065, 0.36, HEX.paper, [0, -0.53, 0.06])
    );
  } else {
    // Lv 3: tall bright tomato + mustard racing high-tops
    parts.push(
      box(0.24, 0.16, 0.26, HEX.tomato, [0, -0.35, 0.01]), box(0.25, 0.055, 0.27, HEX.mustard, [0, -0.33, 0.02]),
      box(0.23, 0.14, 0.35, HEX.tomato, [0, -0.46, 0.06]), box(0.24, 0.05, 0.24, HEX.mustard, [0, -0.45, 0.05]),
      box(0.24, 0.08, 0.11, HEX.paper, [0, -0.48, 0.19]), box(0.25, 0.07, 0.37, HEX.paper, [0, -0.53, 0.06])
    );
  }
  const geo = mergeAndDispose(parts);
  LEG_GEO_CACHE.set(sneakersLevel, geo);
  return geo;
}

export function createAnimatedShopperRig(racerSpec, upgrades = {}) {
  const glovesLevel = clampLevel(upgrades?.gloves ?? upgrades?.glovesLevel);
  const sneakersLevel = clampLevel(upgrades?.sneakers ?? upgrades?.sneakersLevel);
  const mat = getVertexColorMatteMaterial();

  const group = new THREE.Group();
  group.name = `shopper_${racerSpec.id}`;
  const hips = new THREE.Group();
  const torsoPivot = new THREE.Group();
  hips.add(torsoPivot);
  group.add(hips);

  const torsoHeadMesh = new THREE.Mesh(getCachedTorsoHeadGeo(racerSpec), mat);
  addInkOutline(torsoHeadMesh, 0.026);
  torsoPivot.add(torsoHeadMesh);

  const makeLimb = (geo, pos, parent) => {
    const pivot = new THREE.Group();
    pivot.position.set(pos[0], pos[1], pos[2]);
    const mesh = new THREE.Mesh(geo, mat);
    addInkOutline(mesh, 0.026);
    pivot.add(mesh);
    parent.add(pivot);
    return pivot;
  };

  const armGeo = getCachedArmGeo(racerSpec.colorHex, glovesLevel);
  const leftArmPivot = makeLimb(armGeo, [0.34, 0.5, 0.02], torsoPivot);
  const rightArmPivot = makeLimb(armGeo, [-0.34, 0.5, 0.02], torsoPivot);
  const legGeo = getCachedLegGeo(sneakersLevel);
  const leftLegPivot = makeLimb(legGeo, [0.16, 0.02, 0], hips);
  const rightLegPivot = makeLimb(legGeo, [-0.16, 0.02, 0], hips);

  let hasPrevHeading = false, prevHeading = 0, smoothLean = 0, idleTime = 0;

  function updatePose(racerState, dt = 1 / 60) {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    idleTime += safeDt;

    const heading = racerState?.heading ?? 0;
    if (!hasPrevHeading) { prevHeading = heading; hasPrevHeading = true; }
    let dHeading = heading - prevHeading;
    while (dHeading > Math.PI) dHeading -= Math.PI * 2;
    while (dHeading < -Math.PI) dHeading += Math.PI * 2;
    prevHeading = heading;

    const driftLean = racerState?.drift?.active ? -racerState.drift.direction * 0.2 : 0;
    const targetLean = Math.max(-0.28, Math.min(0.28, (safeDt > 1e-4 ? dHeading / safeDt : 0) * 0.08 + driftLean));
    smoothLean += (targetLean - smoothLean) * Math.min(1, safeDt * 12);

    const push = racerState?.push;
    const mode = push?.mode || 'seated';

    if (mode === 'stand-hold') {
      group.position.set(STAND_HOLD_POS[0], STAND_HOLD_POS[1], STAND_HOLD_POS[2]);
      group.rotation.set(0, 0.16, 0);
      hips.position.set(0, 0.56 + Math.sin(idleTime * 4.2) * 0.015, 0);
      torsoPivot.rotation.set(22 * DEG, 0, 0);
      leftArmPivot.rotation.set(-1.95, 0, -0.18);
      rightArmPivot.rotation.set(-1.85, 0, 0.28);
      leftLegPivot.rotation.set(-0.22, 0, 0);
      rightLegPivot.rotation.set(0.28, 0, 0);
      return;
    }

    if (mode === 'pushing') {
      const swing = Math.sin(push?.stridePhase ?? 0);
      const bounce = Math.abs(swing);
      const stumbleRoll = (push?.stumbleTimer ?? 0) > 0 ? Math.sin(idleTime * 34) * 0.18 : 0;
      group.position.set(PUSHING_POS[0], PUSHING_POS[1], PUSHING_POS[2]);
      group.rotation.set(0, 0.18, 0);
      hips.position.set(0, 0.52 + bounce * 0.08, 0);
      torsoPivot.rotation.set(34 * DEG + bounce * 0.05, swing * 0.08, stumbleRoll);
      leftArmPivot.rotation.set(-2.05 + swing * 0.12, 0, -0.18);
      rightArmPivot.rotation.set(-1.95 - swing * 0.12, 0, 0.28);
      leftLegPivot.rotation.set(-swing * 0.85, 0, 0);
      rightLegPivot.rotation.set(swing * 0.85, 0, 0);
      return;
    }

    if (mode === 'vaulting') {
      const timer = Math.max(0, Math.min(VAULT_DURATION, push?.vaultTimer ?? 0));
      const u = 1 - timer / VAULT_DURATION;
      const arc = Math.sin(u * Math.PI);
      group.position.set(
        VAULT_START_POS[0] + (SEATED_POS[0] - VAULT_START_POS[0]) * u,
        VAULT_START_POS[1] + (SEATED_POS[1] - VAULT_START_POS[1]) * u + arc * 0.65,
        VAULT_START_POS[2] + (SEATED_POS[2] - VAULT_START_POS[2]) * u
      );
      group.rotation.set(0, (1 - u) * 0.18, -arc * 0.42);
      hips.position.set(0, 0.52 * (1 - u), 0);
      torsoPivot.rotation.set(30 * DEG * (1 - u) + 5 * DEG * u, 0, 0);
      leftArmPivot.rotation.set(-0.9 - u * 0.3, 0, -arc * 0.45);
      rightArmPivot.rotation.set(-arc * 2.35 - u * 1.18, 0, arc * 0.55);
      leftLegPivot.rotation.set(-1.35 - arc * 0.35, 0, arc * 0.12);
      rightLegPivot.rotation.set(-1.2 - arc * 0.45, 0, -arc * 0.15);
      return;
    }

    // Default: 'seated' high in front seat gripping steering bar
    group.position.set(SEATED_POS[0], SEATED_POS[1], SEATED_POS[2]);
    group.rotation.set(0, 0, smoothLean);
    hips.position.set(0, 0, 0);
    torsoPivot.rotation.set(0.08, 0, smoothLean * 0.25);
    leftArmPivot.rotation.set(-1.18, -0.14, -0.06);
    rightArmPivot.rotation.set(-1.18, 0.14, 0.06);
    leftLegPivot.rotation.set(-1.28, 0.08, 0);
    rightLegPivot.rotation.set(-1.28, -0.08, 0);
  }

  updatePose(null, 0);
  return { group, updatePose };
}
