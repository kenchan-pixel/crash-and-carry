// Multi-mode 3D camera controller for CRASH & CARRY:
// title scenic orbit, starting grid framing, load/boost/wall-safe race chase, & finish reverse hero.

import * as THREE from 'three';
import { CAMERA } from './tuning.js';
import { getBasketLoad } from './cart-load.js';

function getRacerLoad(racer) {
  if (!racer) return 0;
  if (typeof racer.load === 'number') return racer.load;
  if (racer.basket) return getBasketLoad(racer.basket);
  return 0;
}

export function createChaseCamera(camera) {
  const currentPos = new THREE.Vector3(0, 12, -25);
  const currentLook = new THREE.Vector3(0, 1.5, 0);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();

  let currentFov = CAMERA.baseFov;
  let targetFov = CAMERA.baseFov;
  let titleClock = 0;
  let finishClock = 0;
  let smoothLateral = 0;

  function computeTarget(mode, playerRacer, circuit, dt, reducedMotion, snap) {
    if (mode === 'title') {
      // Low in front of the starting grid, all eight carts grinning at the shopper. The flyer covers
      // the left half of the screen, so aim to the left of the carts to seat them in the right half.
      if (!reducedMotion && !snap) titleClock += dt;
      const slots = circuit?.gridSlots ?? [];
      const pole = slots[0] ?? { x: 0, z: 0, heading: 0 };
      const last = slots[slots.length - 1] ?? pole;
      const facing = pole.heading + 0.34 + Math.sin(titleClock * 0.22) * 0.14;
      const outX = Math.sin(facing);
      const outZ = Math.cos(facing);
      const midX = pole.x * 0.72 + last.x * 0.28;
      const midZ = pole.z * 0.72 + last.z * 0.28;
      targetPos.set(midX + outX * 13.5, 3.5, midZ + outZ * 13.5);
      targetLook.set(midX - outZ * 5.2, 0.5, midZ + outX * 5.2);
      targetFov = 56;
      return;
    }

    if (mode === 'grid') {
      const slots = circuit?.gridSlots;
      const backSlot = slots && slots.length > 0 ? slots[slots.length - 1] : null;
      const frontSlot = slots && slots.length > 0 ? slots[0] : null;
      const refX = backSlot?.x ?? playerRacer?.x ?? 0;
      const refZ = backSlot?.z ?? playerRacer?.z ?? -18;
      const h = backSlot?.heading ?? playerRacer?.heading ?? 0;
      const fwdX = Math.sin(h);
      const fwdZ = Math.cos(h);
      const rightX = -fwdZ;
      const rightZ = fwdX;

      targetPos.set(
        refX - fwdX * CAMERA.gridBack + rightX * CAMERA.gridRight,
        CAMERA.gridHeight,
        refZ - fwdZ * CAMERA.gridBack + rightZ * CAMERA.gridRight
      );
      const lookX = frontSlot ? (refX + frontSlot.x) * 0.5 + fwdX * 6 : refX + fwdX * 14;
      const lookZ = frontSlot ? (refZ + frontSlot.z) * 0.5 + fwdZ * 6 : refZ + fwdZ * 14;
      targetLook.set(lookX, 1.5, lookZ);
      targetFov = CAMERA.baseFov;
      return;
    }

    const px = playerRacer?.x ?? 0;
    const pz = playerRacer?.z ?? 0;
    const h = playerRacer?.heading ?? 0;
    const fwdX = Math.sin(h);
    const fwdZ = Math.cos(h);
    // Track right vector for forward heading: (-fwdZ, fwdX)
    const rightX = -fwdZ;
    const rightZ = fwdX;

    if (mode === 'finish') {
      if (!reducedMotion && !snap) finishClock += dt;
      const sway = reducedMotion ? 0 : Math.sin(finishClock * 0.65) * 0.1;
      // Stand on the shelf side and look across the open aisle, so rivals fill the background, not a shelf.
      const shelfSide = Math.max(-1, Math.min(1, (playerRacer?.lateralOffset ?? 0) / 3));
      const fh = h + sway - shelfSide * CAMERA.finishOpenAisleYaw;
      const ffX = Math.sin(fh);
      const ffZ = Math.cos(fh);
      // Camera looks back at cart along -fwd, so screen-right is (+cos(h), -sin(h))
      const screenRightX = Math.cos(fh);
      const screenRightZ = -Math.sin(fh);

      let camX = px + ffX * CAMERA.finishFront + screenRightX * 0.65;
      let camZ = pz + ffZ * CAMERA.finishFront + screenRightZ * 0.65;

      // Gently keep finish camera inside aisle walls
      if (circuit?.spline) {
        const proj = circuit.spline.projectPoint(camX, camZ, playerRacer?.trackS ?? null);
        const maxLat = Math.max(2.5, proj.frame.halfWidth - 1.1);
        if (Math.abs(proj.lateral) > maxLat) {
          const safeLat = Math.sign(proj.lateral) * maxLat;
          camX = proj.frame.x + proj.frame.rightX * safeLat;
          camZ = proj.frame.z + proj.frame.rightZ * safeLat;
        }
      }

      targetPos.set(camX, CAMERA.finishHeight, camZ);
      // Shift look target toward screen-right so player cart sits in left third while receipt fills right
      targetLook.set(px + screenRightX * 1.55, 1.28, pz + screenRightZ * 1.55);
      targetFov = CAMERA.finishFov;
      return;
    }

    // Default: mode === 'race'
    const load = getRacerLoad(playerRacer);
    const tallBonus = load >= CAMERA.tallStackThreshold ? CAMERA.tallStackHeightBonus : 0;
    const driftDir = playerRacer?.drift?.active ? playerRacer.drift.direction : 0;
    const desiredLateral = reducedMotion ? 0 : driftDir * CAMERA.driftLateralShift;
    if (snap) {
      smoothLateral = desiredLateral;
    } else {
      smoothLateral += (desiredLateral - smoothLateral) * Math.min(1, dt * 6);
    }

    let backDist = CAMERA.chaseBack;
    let camX = px - fwdX * backDist + rightX * smoothLateral;
    let camZ = pz - fwdZ * backDist + rightZ * smoothLateral;

    // Gently pull camera in & inside wall margin so it never clips behind shelves. In the EXPRESS lane
    // the cart itself is past the shelves, so the camera follows it there.
    const offAisle = Math.abs(playerRacer?.lateralOffset ?? 0) > (circuit?.spline?.sampleAtS(playerRacer.trackS).halfWidth ?? Infinity);
    if (circuit?.spline && !offAisle) {
      const proj = circuit.spline.projectPoint(camX, camZ, playerRacer?.trackS ?? null);
      const safeHalf = Math.max(2.6, proj.frame.halfWidth - 1.15);
      if (Math.abs(proj.lateral) > safeHalf) {
        const excess = Math.abs(proj.lateral) - safeHalf;
        backDist = Math.max(4.4, CAMERA.chaseBack - excess * 0.85);
        camX = px - fwdX * backDist + rightX * smoothLateral;
        camZ = pz - fwdZ * backDist + rightZ * smoothLateral;

        const proj2 = circuit.spline.projectPoint(camX, camZ, playerRacer?.trackS ?? null);
        const safeHalf2 = Math.max(2.6, proj2.frame.halfWidth - 1.0);
        if (Math.abs(proj2.lateral) > safeHalf2) {
          const clamped = Math.sign(proj2.lateral) * safeHalf2;
          camX = proj2.frame.x + proj2.frame.rightX * clamped;
          camZ = proj2.frame.z + proj2.frame.rightZ * clamped;
        }
      }
    }

    targetPos.set(camX, CAMERA.chaseHeight + tallBonus, camZ);
    targetLook.set(
      px + fwdX * CAMERA.chaseLookAhead + rightX * (smoothLateral * 0.55),
      1.35 + tallBonus * 0.45,
      pz + fwdZ * CAMERA.chaseLookAhead + rightZ * (smoothLateral * 0.55)
    );

    const boosting = (playerRacer?.drift?.boostTimer ?? 0) > 0;
    targetFov = !reducedMotion && boosting ? CAMERA.boostFov : CAMERA.baseFov;
  }

  function applyCamera() {
    camera.position.copy(currentPos);
    camera.lookAt(currentLook);
    if (Math.abs(camera.fov - currentFov) > 0.02) {
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }
  }

  function snapTo(mode, playerRacer, circuit) {
    finishClock = 0;
    computeTarget(mode, playerRacer, circuit, 0, false, true);
    currentPos.copy(targetPos);
    currentLook.copy(targetLook);
    currentFov = targetFov;
    applyCamera();
  }

  function update(mode, playerRacer, circuit, dt = 1 / 60, reducedMotion = false) {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    computeTarget(mode, playerRacer, circuit, safeDt, reducedMotion, false);

    const posAlpha = 1 - Math.exp(-(mode === 'race' ? 9.5 : 4.5) * safeDt);
    const lookAlpha = 1 - Math.exp(-(mode === 'race' ? 12.0 : 5.5) * safeDt);
    const fovAlpha = 1 - Math.exp(-6.5 * safeDt);

    currentPos.lerp(targetPos, posAlpha);
    currentLook.lerp(targetLook, lookAlpha);
    currentFov += (targetFov - currentFov) * fovAlpha;
    applyCamera();
  }

  return { update, snapTo };
}
