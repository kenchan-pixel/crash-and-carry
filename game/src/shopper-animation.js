// Moves a shopper's joints: pushing the cart at the start, vaulting in, steering, leaning into drifts,
// panicking in a spin and cheering at the till. Everything is derived from the racer's current state.

import * as THREE from 'three';
import { PUSH_START } from './push-start.js';

export const SHOPPER_JOINTS = Object.freeze([
  'torso', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg', 'calmFace', 'shockedFace', 'cheeringFace',
]);

const PUSH_SPOT = [0.52, 0, -2.28];
const VAULT_SPOT = [0.52, 0.35, -1.9];
const SEAT_SPOT = [0, 1.0, 0.46];

const STANDING_HIPS = 0.7;

function createJoints(shoulderX, hipX) {
  const joints = Object.fromEntries(SHOPPER_JOINTS.map((name) => [name, new THREE.Group()]));
  joints.head.position.y = 0.62;
  joints.leftArm.position.set(shoulderX, 0.5, 0.02);
  joints.rightArm.position.set(-shoulderX, 0.5, 0.02);
  joints.leftLeg.position.set(hipX, 0.04, 0);
  joints.rightLeg.position.set(-hipX, 0.04, 0);
  joints.torso.add(joints.head, joints.leftArm, joints.rightArm);
  joints.head.add(joints.calmFace, joints.shockedFace, joints.cheeringFace);
  return joints;
}

export function createAnimatedShopperRig({ id }) {
  const isPair = id === 'twins';
  const joints = createJoints(isPair ? 0.76 : 0.42, isPair ? 0.42 : 0.18);
  const { torso, head, leftArm, rightArm, leftLeg, rightLeg } = joints;
  const group = new THREE.Group();
  const hips = new THREE.Group();
  hips.add(torso, leftLeg, rightLeg);
  group.add(hips);
  let clock = 0;

  function wearFace(name) {
    for (const face of ['calmFace', 'shockedFace', 'cheeringFace']) joints[face].scale.setScalar(face === name ? 1 : 0.0001);
  }

  function poseBehindCart(stride) {
    const lift = Math.abs(stride);
    group.position.set(...PUSH_SPOT);
    group.rotation.set(0, 0.06, 0);
    hips.position.y = STANDING_HIPS + lift * 0.07;
    torso.rotation.set(0.5 + lift * 0.05, stride * 0.08, 0);
    head.rotation.set(-0.42, 0, stride * 0.06);
    leftArm.rotation.set(-2.0 + stride * 0.1, 0, -0.05);
    rightArm.rotation.set(-2.0 - stride * 0.1, 0, 0.05);
    leftLeg.rotation.set(0.12 - stride * 0.9, 0, 0);
    rightLeg.rotation.set(0.12 + stride * 0.9, 0, 0);
  }

  function poseVault(progress) {
    const arc = Math.sin(progress * Math.PI);
    group.position.fromArray(VAULT_SPOT).lerp({ x: SEAT_SPOT[0], y: SEAT_SPOT[1], z: SEAT_SPOT[2] }, progress);
    group.position.y += arc * 1.15;
    group.rotation.set(0, 0, -arc * 0.35);
    hips.position.y = STANDING_HIPS * (1 - progress);
    torso.rotation.set(0.4 * (1 - progress), 0, 0);
    head.rotation.set(-0.2, 0, 0);
    leftArm.rotation.set(-1.2 - arc * 1.6, 0, arc * 0.5);
    rightArm.rotation.set(-1.2 - arc * 1.6, 0, -arc * 0.5);
    leftLeg.rotation.set(-1.3 + arc * 0.7, 0, 0);
    rightLeg.rotation.set(-1.3 - arc * 0.3, 0, 0);
  }

  function poseSeated(lean, steer) {
    group.position.set(...SEAT_SPOT);
    group.rotation.set(0, 0, lean * 0.55);
    hips.position.y = 0;
    torso.rotation.set(0.1, steer * 0.25, lean * 0.5);
    head.rotation.set(-0.04, steer * 0.5, -lean * 0.35);
    leftArm.rotation.set(-1.32 + steer * 0.2, 0, -0.22);
    rightArm.rotation.set(-1.32 - steer * 0.2, 0, 0.22);
    leftLeg.rotation.set(-1.42, 0.16, 0);
    rightLeg.rotation.set(-1.42, -0.16, 0);
  }

  function throwArmsUp(wave, spread) {
    leftArm.rotation.set(-2.95, 0, spread + wave);
    rightArm.rotation.set(-2.95, 0, -spread + wave);
  }

  // `lean` > 0 tips the shopper to the cart's right-hand side.
  function updatePose(racer, dt, lean) {
    clock += dt;
    const push = racer.push;
    const mode = push?.mode ?? 'seated';
    const spinning = (racer.spinTimer ?? 0) > 0;
    if (mode === 'stand-hold') poseBehindCart(push.rockTimer > 0 ? Math.sin((push.rockTimer / PUSH_START.rockSec) * Math.PI) * 0.7 : Math.sin(clock * 4) * 0.06);
    else if (mode === 'pushing') poseBehindCart(Math.sin(push.stridePhase ?? 0));
    else if (mode === 'vaulting') poseVault(1 - THREE.MathUtils.clamp((push.vaultTimer ?? 0) / PUSH_START.vaultSec, 0, 1));
    else poseSeated(lean, lean);

    if (spinning) {
      throwArmsUp(Math.sin(racer.spinTimer * 30) * 0.35, 0.7);
      head.rotation.z = Math.sin(racer.spinTimer * 22) * 0.2;
    } else if (racer.isFlying) {
      throwArmsUp(Math.sin(clock * 14) * 0.12, 0.6);
      head.rotation.x = -0.1;
    } else if (racer.finished && !racer.outAfterLap && mode === 'seated') {
      throwArmsUp(Math.sin(clock * 9) * 0.18, 0.45);
      head.rotation.x = -0.12;
    }
    const thrilled = racer.finished || racer.isFlying || (racer.drift?.boostTimer ?? 0) > 0 || mode === 'vaulting';
    wearFace(spinning || racer.outAfterLap ? 'shockedFace' : thrilled ? 'cheeringFace' : 'calmFace');
  }

  return { group, joints, updatePose };
}
