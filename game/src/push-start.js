// Push-Start & Post-Spin Push-Back-On rhythm mechanic.
// Start: 4 rhythmic steps (3x W, 4th Space jump-on). Post-spin: 2 steps (W, Space jump-on).
// Holding W continuously still walks & auto-hops for beginners (slower, no hop boost).

import { CART } from './tuning.js';

export const PUSH_TUNING = Object.freeze({
  startSteps: 4,
  postSpinSteps: 2,
  baseStepIntervalSec: 0.35,
  goodWindowSec: 0.10,
  hopWindowSec: 0.12,
  goodImpulse: 2.6,
  missImpulse: 1.5,
  hopBoostDurationSec: 0.5,
  hopBoostSpeed: 5.0,
  stumbleSlowSec: 0.35,
  maxAutoStepGrace: 5,
});

export function createPushState() {
  return {
    mode: 'stand-hold', // 'stand-hold' | 'pushing' | 'vaulting' | 'seated'
    totalSteps: PUSH_TUNING.startSteps,
    stepIndex: 0,       // 0..totalSteps-1 (0..2 = push W, 3 = hop Space)
    beatTimer: 0,
    stepInterval: PUSH_TUNING.baseStepIntervalSec,
    vaultTimer: 0,
    stumbleTimer: 0,
    stepConsumed: false,
    perfectSteps: 0,
    hopQuality: 'none', // 'perfect' | 'ok' | 'stumble' | 'none'
    stridePhase: 0,
    requireSpaceRelease: false,
    lastFeedback: '',
    lastFeedbackTimer: 0,
  };
}

export function beginStartPush(push, gearMods = {}) {
  push.mode = 'pushing';
  push.totalSteps = PUSH_TUNING.startSteps;
  push.stepIndex = 0;
  push.stepInterval = gearMods.stepIntervalSec ?? PUSH_TUNING.baseStepIntervalSec;
  push.beatTimer = push.stepInterval * 0.65; // first beat arrives quickly after GO chime
  push.vaultTimer = 0;
  push.stumbleTimer = 0;
  push.stepConsumed = false;
  push.perfectSteps = 0;
  push.hopQuality = 'none';
  push.lastFeedback = 'TAP W ON BEAT!';
  push.lastFeedbackTimer = 0.7;
}

export function beginPostSpinPush(push, gearMods = {}) {
  push.mode = 'pushing';
  push.totalSteps = PUSH_TUNING.postSpinSteps;
  push.stepIndex = 0;
  push.stepInterval = gearMods.stepIntervalSec ?? PUSH_TUNING.baseStepIntervalSec;
  push.beatTimer = push.stepInterval * 0.55;
  push.vaultTimer = 0;
  push.stumbleTimer = 0;
  push.stepConsumed = false;
  push.perfectSteps = 0;
  push.hopQuality = 'none';
  push.lastFeedback = 'PUSH W → SPACE!';
  push.lastFeedbackTimer = 0.7;
}

export function forceSeatImmediately(push) {
  push.mode = 'seated';
  push.vaultTimer = 0;
  push.stumbleTimer = 0;
  push.stepConsumed = false;
}

export function stepPushMechanic(
  racer,
  { dt, wPressed, wHeld, spacePressed, autoPush = false, aiTimingError = null, load = 0, gearMods = {} }
) {
  const push = racer.push;
  if (push.lastFeedbackTimer > 0) {
    push.lastFeedbackTimer = Math.max(0, push.lastFeedbackTimer - dt);
  }
  if (push.stumbleTimer > 0) {
    push.stumbleTimer = Math.max(0, push.stumbleTimer - dt);
  }

  if (push.mode === 'stand-hold' || push.mode === 'seated') {
    if (push.requireSpaceRelease && !spacePressed) {
      push.requireSpaceRelease = false;
    }
    return { active: push.mode !== 'seated', event: null };
  }

  if (push.mode === 'vaulting') {
    push.vaultTimer = Math.max(0, push.vaultTimer - dt);
    if (push.vaultTimer <= 0) {
      push.mode = 'seated';
      return { active: false, event: { type: 'push-seated', racerId: racer.id, isPlayer: racer.isPlayer } };
    }
    return { active: true, event: null };
  }

  // Active pushing phase
  const interval = push.stepInterval;
  const goodWindow = PUSH_TUNING.goodWindowSec;
  const hopWindow = gearMods.hopWindowSec ?? PUSH_TUNING.hopWindowSec;
  const baseGoodImpulse = gearMods.pushImpulse ?? PUSH_TUNING.goodImpulse;
  const hopBoostDur = gearMods.hopBoostDurationSec ?? PUSH_TUNING.hopBoostDurationSec;
  const loadScale = Math.max(0.68, 1 - load * CART.pushPenaltyPerLoad);
  const isHopStep = push.stepIndex === push.totalSteps - 1;

  push.beatTimer -= dt;
  push.stridePhase += dt * (Math.PI * 2 / interval);

  const distToBeat = Math.abs(push.beatTimer);
  let emitted = null;

  // Determine effective player / auto / AI trigger for current beat
  let triggerPush = wPressed;
  let triggerHop = spacePressed;

  if (autoPush || aiTimingError !== null) {
    // Auto-push uses medium accuracy (~0.08s error); AI uses per-racer timing jitter
    const err = aiTimingError !== null ? aiTimingError : 0.085;
    if (!push.stepConsumed && push.beatTimer <= err * 0.5) {
      if (isHopStep) triggerHop = true;
      else triggerPush = true;
    }
  }

  // Early Space before the final hop step = stumble penalty (cannot skip steps!)
  if (triggerHop && !isHopStep && !push.stepConsumed) {
    push.stumbleTimer = PUSH_TUNING.stumbleSlowSec;
    push.lastFeedback = 'TOO EARLY!';
    push.lastFeedbackTimer = 0.55;
    racer.speed = Math.max(0, racer.speed * 0.88);
  }

  if (!push.stepConsumed) {
    if (!isHopStep && triggerPush) {
      const accurate =
        aiTimingError !== null
          ? Math.abs(aiTimingError) <= goodWindow
          : autoPush
            ? true
            : distToBeat <= goodWindow;
      const impulse = (accurate ? baseGoodImpulse : PUSH_TUNING.missImpulse) * loadScale;
      racer.speed = Math.min(CART.baseTopSpeed, racer.speed + impulse);
      if (accurate) push.perfectSteps += 1;
      push.stepConsumed = true;
      push.lastFeedback = accurate ? 'GOOD PUSH!' : 'OFF BEAT';
      push.lastFeedbackTimer = 0.45;
      emitted = {
        type: 'push-step',
        racerId: racer.id,
        isPlayer: racer.isPlayer,
        step: push.stepIndex + 1,
        totalSteps: push.totalSteps,
        accurate,
      };
    } else if (isHopStep && triggerHop) {
      const accurate =
        aiTimingError !== null
          ? Math.abs(aiTimingError) <= hopWindow
          : autoPush
            ? true
            : distToBeat <= hopWindow;
      const impulse = (accurate ? baseGoodImpulse : PUSH_TUNING.missImpulse) * loadScale;
      racer.speed = Math.min(CART.baseTopSpeed, racer.speed + impulse);
      push.hopQuality = accurate ? 'perfect' : 'ok';
      push.mode = 'vaulting';
      push.vaultTimer = 0.35;
      push.requireSpaceRelease = true;
      if (!accurate) {
        push.stumbleTimer = PUSH_TUNING.stumbleSlowSec;
        push.lastFeedback = 'CLUMSY HOP';
      } else {
        push.lastFeedback = 'PERFECT VAULT!';
      }
      push.lastFeedbackTimer = 0.7;
      emitted = {
        type: 'push-hop',
        racerId: racer.id,
        isPlayer: racer.isPlayer,
        accurate,
        boostDuration: accurate ? hopBoostDur : 0,
        boostSpeed: accurate ? PUSH_TUNING.hopBoostSpeed : 0,
      };
      return { active: true, event: emitted };
    }
  }

  // Beat elapsed: advance step (holding W auto-advances gently with missImpulse so beginners never stall!)
  if (push.beatTimer <= -goodWindow) {
    if (!push.stepConsumed) {
      const fallbackImpulse = (wHeld ? PUSH_TUNING.missImpulse : PUSH_TUNING.missImpulse * 0.75) * loadScale;
      racer.speed = Math.min(CART.baseTopSpeed, racer.speed + fallbackImpulse);
      if (isHopStep) {
        // Missed Space on final step -> auto-climb onto seat smoothly without boost
        push.hopQuality = 'ok';
        push.mode = 'vaulting';
        push.vaultTimer = 0.35;
        push.lastFeedback = 'CLIMBED IN';
        push.lastFeedbackTimer = 0.6;
        return {
          active: true,
          event: {
            type: 'push-hop',
            racerId: racer.id,
            isPlayer: racer.isPlayer,
            accurate: false,
            boostDuration: 0,
            boostSpeed: 0,
          },
        };
      }
      emitted = {
        type: 'push-step',
        racerId: racer.id,
        isPlayer: racer.isPlayer,
        step: push.stepIndex + 1,
        totalSteps: push.totalSteps,
        accurate: false,
      };
    }

    push.stepIndex += 1;
    push.stepConsumed = false;
    push.beatTimer += interval;
  }

  return { active: true, event: emitted };
}
