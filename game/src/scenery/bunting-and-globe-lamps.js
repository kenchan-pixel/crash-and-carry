// Party trim for the last night: strings of pennants across the aisle and rows of globe lamps along it.

import * as THREE from 'three';
import { HEX } from '../tuning.js';
import { createFlyerMaterial, createFlyerMesh, frameFacingShoppers, placeInFrame } from './flyer-mesh.js';

const STRING_SPACING = 21;
const STRING_HEIGHT = 10.8;
const STRING_SAG = 2;
const PENNANTS = 13;
const LAMP_SPACING = 13;
const LAMP_HEIGHT = 9.6;
const ROOF_HOOK = 12.2;
const ARCH_VIEW = 34;

// The run-up to the checkout arch stays empty so the arch is always read whole.
const hidesArch = (spline, s) => {
  const ahead = spline.signedDeltaS(s, 0);
  return ahead > -5 && ahead < ARCH_VIEW;
};

const hidesBanner = ({ spline, totalLength }, banners, s, reach) =>
  banners.some(([, sFrac]) => {
    const ahead = spline.signedDeltaS(s, sFrac * totalLength);
    return ahead > -6 && ahead < reach;
  });

function addString(mesh, frame, halfSpan, inks) {
  const hang = (t) => STRING_HEIGHT - STRING_SAG * (1 - (2 * t - 1) ** 2);
  const at = (t, drop) => placeInFrame(frame, (t * 2 - 1) * halfSpan, hang(t) - drop, 0);
  for (let i = 0; i < PENNANTS; i++) {
    const t0 = (i + 0.06) / PENNANTS;
    const t1 = (i + 0.94) / PENNANTS;
    const tip = at((t0 + t1) / 2, 1.25);
    const hex = inks[i % inks.length];
    mesh.tri(tip, at(t1, 0), at(t0, 0), hex);
    mesh.tri(tip, at(t0, 0), at(t1, 0), hex);
    mesh.quad(at(i / PENNANTS, 0), at((i + 1) / PENNANTS, 0), at((i + 1) / PENNANTS, -0.09), at(i / PENNANTS, -0.09), HEX.ink);
  }
}

export function buildBunting(circuit, theme, isOpen) {
  const { spline, totalLength } = circuit;
  const mesh = createFlyerMesh({ sunLift: 2.4 });
  const count = Math.round(totalLength / STRING_SPACING);
  for (let i = 0; i < count; i++) {
    const s = (i / count) * totalLength;
    if (hidesBanner(circuit, theme.banners, s, 27) || hidesArch(spline, s) || !isOpen(s)) continue;
    addString(mesh, frameFacingShoppers(spline, s), spline.sampleAtS(s).halfWidth + 1.4, theme.bunting);
  }
  return mesh.toMesh(createFlyerMaterial());
}

export function buildGlobeLamps(circuit, theme) {
  const { spline, totalLength } = circuit;
  const fittings = createFlyerMesh({ sunLift: 1 });
  const spots = [];
  const count = Math.round(totalLength / LAMP_SPACING);
  for (let i = 0; i < count; i++) {
    const s = ((i + 0.5) / count) * totalLength;
    if (hidesArch(spline, s) || hidesBanner(circuit, theme.banners, s, 13)) continue;
    for (const side of [-1, 1]) {
      const frame = frameFacingShoppers(spline, s, side * 4.6);
      spots.push(frame);
      fittings.box(frame, [0, (LAMP_HEIGHT + ROOF_HOOK) / 2 + 0.3, 0], [0.07, ROOF_HOOK - LAMP_HEIGHT - 0.6, 0.07], HEX.ink);
      fittings.box(frame, [0, LAMP_HEIGHT + 0.52, 0], [0.5, 0.26, 0.5], theme.lampCap);
    }
  }
  const globes = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.56, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    spots.length
  );
  const matrix = new THREE.Matrix4();
  spots.forEach((spot, i) => globes.setMatrixAt(i, matrix.makeTranslation(spot.x, LAMP_HEIGHT, spot.z)));
  const lit = new THREE.Color(theme.lampGlow);
  const dark = new THREE.Color(HEX.wood);

  // `isOff(x)` tells whether the lights at that place in the hall are out.
  function switchOff(isOff) {
    spots.forEach((spot, i) => globes.setColorAt(i, isOff(spot.x) ? dark : lit));
    globes.instanceColor.needsUpdate = true;
  }
  switchOff(() => false);

  const lampGroup = new THREE.Group();
  lampGroup.add(fittings.toMesh(createFlyerMaterial()), globes);
  return { lampGroup, switchOff };
}
