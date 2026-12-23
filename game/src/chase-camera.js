// Where the shopper sees the race from: the line-up behind the title, the grid, the ride behind the cart
// with everything that makes it feel fast, and the hero shot at the till.

import * as THREE from 'three';
import { CAMERA, CART } from './tuning.js';
import { getBasketLoad } from './cart-load.js';
import { aimIntoGarage } from './garage-camera.js';

function getRacerLoad(racer) {
  if (!racer) return 0;
  if (typeof racer.load === 'number') return racer.load;
  if (racer.basket) return getBasketLoad(racer.basket);
  return 0;
}

// While the shopper's cart spins the camera steps back and up, to show the whole turn and the arrow on the floor
const SPIN_STEP_BACK = 1.6;
const SPIN_STEP_UP = 1.3;

const wrapAngle = (rad) => Math.atan2(Math.sin(rad), Math.cos(rad));

// What the ride behind the cart remembers from frame to frame.
function createRide() {
  return {
    x: 0, z: 0, yaw: 0, lateral: 0, tall: 0, shelfX: 0, shelfZ: 0, kick: 0, pullBack: 0, lastBoost: 0,
    spinStep: 0, jolt: 0, clock: 0, rise: 0, wasFlying: false, wasSpinning: false, wasWobbling: false, wasOnShelf: false,
  };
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
  let lastMode = 'title';
  const ride = createRide();
  const glidePos = new THREE.Vector3();
  const glideLook = new THREE.Vector3();

  function frameTheScene(mode, playerRacer, circuit, dt, reducedMotion, snap) {
    if (mode === 'garage') {
      targetFov = aimIntoGarage(targetPos, targetLook, circuit, camera.aspect);
      return;
    }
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
      // Runs along when the field starts running
      const gone = playerRacer?.speed > 0 ? Math.max(0, (playerRacer.x - refX) * fwdX + (playerRacer.z - refZ) * fwdZ) : 0;

      targetPos.set(
        refX + fwdX * (gone - CAMERA.gridBack) + rightX * CAMERA.gridRight,
        CAMERA.gridHeight,
        refZ + fwdZ * (gone - CAMERA.gridBack) + rightZ * CAMERA.gridRight
      );
      const ahead = gone + (frontSlot ? 6 : 14);
      const lookX = (frontSlot ? (refX + frontSlot.x) * 0.5 : refX) + fwdX * ahead;
      const lookZ = (frontSlot ? (refZ + frontSlot.z) * 0.5 : refZ) + fwdZ * ahead;
      targetLook.set(lookX, 0.4, lookZ);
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
      let screenRightX = Math.cos(fh);
      let screenRightZ = -Math.sin(fh);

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
        // Held off the outer shelf of a bend it would end up in the shopper's cap: stand further up the aisle.
        if (Math.hypot(camX - px, camZ - pz) < CAMERA.finishTooNear) {
          const upTheAisle = circuit.spline.pointAt((playerRacer?.trackS ?? 0) + CAMERA.finishFront, 0);
          camX = upTheAisle.x;
          camZ = upTheAisle.z;
          const metres = Math.hypot(camX - px, camZ - pz) || 1;
          screenRightX = (camZ - pz) / metres;
          screenRightZ = -(camX - px) / metres;
        }
      }

      targetPos.set(camX, CAMERA.finishHeight, camZ);
      // Shift look target toward screen-right so player cart sits in left third while receipt fills right
      targetLook.set(px + screenRightX * 1.55, 1.28, pz + screenRightZ * 1.55);
      targetFov = CAMERA.finishFov;
      return;
    }
  }

  // Rides behind the way the cart TRAVELS, not behind its nose: in a drift the shopper sees the flank of the
  // cart while the aisle keeps streaming towards them.
  function rideBehind(racer, circuit, dt, reducedMotion, snap) {
    const { x, z, heading, speed, drift } = racer;
    const ease = (from, to, perSec) => (snap ? to : from + (to - from) * (1 - Math.exp(-perSec * dt)));
    const pace = Math.max(0, Math.min(1, speed / CART.baseTopSpeed));
    const boost = Math.min(1, drift.boostBonus / CAMERA.fullBoost);

    // Look a little into the bend, where the cart will be in a moment
    const turn = racer.spinTimer > 0 ? 0 : drift.turnRate;
    const wantedYaw = heading - turn * CAMERA.lookIntoBendSec;
    ride.yaw = snap ? wantedYaw : ride.yaw + wrapAngle(wantedYaw - ride.yaw) * (1 - Math.exp(-CAMERA.yawPerSec * dt));

    if (boost > ride.lastBoost + 0.2 && !reducedMotion) ride.kick = 1;
    ride.lastBoost = boost;
    ride.kick = ease(ride.kick, 0, 2.6);
    ride.pullBack = ease(ride.pullBack, ride.kick * CAMERA.boostPullBack, 12);
    ride.spinStep = ease(ride.spinStep, racer.spinTimer > 0 ? 1 : 0, racer.spinTimer > 0 ? 9 : 4);
    ride.lateral = ease(ride.lateral, reducedMotion ? 0 : drift.direction * CAMERA.driftLateralShift, 6);
    ride.rise = ease(ride.rise, racer.height, 9);
    ride.tall = ease(ride.tall, getRacerLoad(racer) >= CAMERA.tallStackThreshold ? CAMERA.tallStackHeightBonus : 0, 4);

    const [fwdX, fwdZ] = [Math.sin(ride.yaw), Math.cos(ride.yaw)];
    const [rightX, rightZ] = [-fwdZ, fwdX];
    // A wide lens shrinks what is close: move in with it, so only the aisle rushes away and the cart stays big.
    const lens = Math.tan((CAMERA.baseFov * Math.PI) / 360) / Math.tan((currentFov * Math.PI) / 360);
    const back = CAMERA.chaseBack * (0.3 + 0.7 * lens) + ride.pullBack + ride.spinStep * SPIN_STEP_BACK;
    targetPos.set(x - fwdX * back + rightX * ride.lateral, CAMERA.chaseHeight + ride.tall + ride.rise * CAMERA.riseWithJump + ride.spinStep * SPIN_STEP_UP, z - fwdZ * back + rightZ * ride.lateral);
    targetLook.set(
      x + fwdX * CAMERA.chaseLookAhead + rightX * ride.lateral * 0.5,
      CAMERA.lookHeight + ride.tall * 0.45 + ride.rise * CAMERA.lookUpInJump,
      z + fwdZ * CAMERA.chaseLookAhead + rightZ * ride.lateral * 0.5
    );
    keepOffShelves(racer, circuit, ease);

    const speedFov = CAMERA.baseFov + (CAMERA.topSpeedFov - CAMERA.baseFov) * pace ** 1.6;
    targetFov = reducedMotion ? CAMERA.calmFov : speedFov + (CAMERA.boostFov - CAMERA.topSpeedFov) * boost;
    shake(racer, pace, boost, dt, reducedMotion || snap);
  }

  // In the EXPRESS lane the cart itself is past the shelves, so the camera follows it there.
  function keepOffShelves(racer, circuit, ease) {
    const { spline } = circuit;
    let [shiftX, shiftZ] = [0, 0];
    if (Math.abs(racer.lateralOffset) <= spline.sampleAtS(racer.trackS).halfWidth) {
      const { lateral, frame } = spline.projectPoint(targetPos.x, targetPos.z, racer.trackS);
      const room = Math.max(2.6, frame.halfWidth - 1.0);
      const over = Math.sign(lateral) * Math.max(0, Math.abs(lateral) - room);
      [shiftX, shiftZ] = [-frame.rightX * over, -frame.rightZ * over];
    }
    ride.shelfX = ease(ride.shelfX, shiftX, 12);
    ride.shelfZ = ease(ride.shelfZ, shiftZ, 12);
    targetPos.x += ride.shelfX;
    targetPos.z += ride.shelfZ;
  }

  // A fine buzz near top speed and a real jolt when something hits the cart.
  function shake(racer, pace, boost, dt, calm) {
    const isSpinning = racer.spinTimer > 0;
    const isWobbling = racer.wobbleTimer > 0;
    if (ride.wasFlying && !racer.isFlying) ride.jolt = Math.max(ride.jolt, 0.8);
    ride.wasFlying = racer.isFlying;
    if (isSpinning && !ride.wasSpinning) ride.jolt = 1;
    else if (isWobbling && !ride.wasWobbling) ride.jolt = 0.7;
    else if (racer.touchingWall && !ride.wasOnShelf) ride.jolt = Math.max(ride.jolt, 0.3 * pace);
    ride.wasSpinning = isSpinning;
    ride.wasWobbling = isWobbling;
    ride.wasOnShelf = racer.touchingWall;
    ride.clock += dt;
    ride.jolt *= Math.exp(-7 * dt);
    if (calm) return;
    const buzz = CAMERA.speedBuzz * Math.max(0, pace - 0.75) * 4 * (1 + boost);
    const up = Math.sin(ride.clock * 71) * buzz + Math.sin(ride.clock * 52) * ride.jolt * CAMERA.jolt;
    const sideways = Math.sin(ride.clock * 43 + 1) * ride.jolt * CAMERA.jolt;
    targetPos.y += up;
    targetLook.y += up * 0.4 - Math.sin(ride.clock * 47) * ride.jolt * CAMERA.jolt * 1.4;
    targetPos.x += Math.cos(ride.yaw) * sideways;
    targetPos.z -= Math.sin(ride.yaw) * sideways;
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
    Object.assign(ride, createRide());
    if (mode === 'race') rideBehind(playerRacer, circuit, 0, false, true);
    else frameTheScene(mode, playerRacer, circuit, 0, false, true);
    lastMode = mode;
    currentPos.copy(targetPos);
    currentLook.copy(targetLook);
    currentFov = targetFov;
    applyCamera();
  }

  function update(mode, playerRacer, circuit, dt = 1 / 60, reducedMotion = false) {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    const fovAlpha = 1 - Math.exp(-(targetFov > currentFov ? 7 : 3.5) * safeDt);
    if (mode === 'race') {
      const jumped = Math.hypot(playerRacer.x - ride.x, playerRacer.z - ride.z) > CAMERA.jumpMetres;
      const isNewView = lastMode !== 'race';
      rideBehind(playerRacer, circuit, safeDt, reducedMotion, isNewView);
      // Coming from another view, or after a cart was put back on the road, glide over instead of cutting.
      if (isNewView || jumped) {
        glidePos.copy(currentPos).sub(targetPos);
        glideLook.copy(currentLook).sub(targetLook);
      }
      const fade = Math.exp(-CAMERA.glidePerSec * safeDt);
      currentPos.copy(targetPos).add(glidePos.multiplyScalar(fade));
      currentLook.copy(targetLook).add(glideLook.multiplyScalar(fade));
      ride.x = playerRacer.x;
      ride.z = playerRacer.z;
    } else {
      frameTheScene(mode, playerRacer, circuit, safeDt, reducedMotion, false);
      currentPos.lerp(targetPos, 1 - Math.exp(-4.5 * safeDt));
      currentLook.lerp(targetLook, 1 - Math.exp(-5.5 * safeDt));
    }
    lastMode = mode;
    currentFov += (targetFov - currentFov) * fovAlpha;
    applyCamera();
  }

  return { update, snapTo };
}
