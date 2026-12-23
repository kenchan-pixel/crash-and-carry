// The push-start: tap along with the countdown, run behind the cart at GO, hop on. Every good tap makes the
// launch faster, a missed one costs nothing else. After a spin there is a shorter run and no beat to hit.

import { applyBoost } from './drift-boost.js';
import { CART, SIM } from './physics-tuning.js';

export const PUSH_START = Object.freeze({
  tapWindowSec: 0.2, // either side of a beep
  goWindowSec: 0.25,
  runSec: 1.0,
  runSpeed: 11,
  backOnRunSec: 0.35,
  backOnSpeed: 9,
  runAccel: 16,
  vaultSec: 0.35,
  launchPerTap: 1.75, // m/s, fading away over launchSec
  launchSec: 1.2,
  rockSec: 0.3,
});

const BEEPS = SIM.countdownBeeps;
const START_VERDICTS = ['', 'GOOD START', 'GREAT START', 'FLYING START', 'PERFECT START'];
const VERDICT_SEC = 0.7;

// Seconds before GO at which a beat sounds; the last beat is GO itself.
const beatAt = (beat) => (BEEPS - beat) * SIM.countdownBeepInterval;
const windowOf = (beat, gearMods) => (beat === BEEPS ? PUSH_START.goWindowSec : PUSH_START.tapWindowSec) + (gearMods.widerTapSec ?? 0);

export function createPushState() {
  return {
    mode: 'stand-hold', // 'stand-hold' | 'pushing' | 'vaulting' | 'seated'
    marks: new Array(BEEPS + 1).fill(null), // 'good' | 'miss' for every beat of the countdown that is over
    isBackOn: false, // running back after a spin, not starting
    runLeft: 0,
    vaultTimer: 0,
    rockTimer: 0, // the cart rocks forward at every tap
    stridePhase: 0,
    requireSpaceRelease: false, // the hop press must not start a drift
    verdict: '',
    verdictSec: 0,
  };
}

function say(push, verdict) {
  push.verdict = verdict;
  push.verdictSec = VERDICT_SEC;
}

function markTap({ push, id, isPlayer }, beat, accurate) {
  push.rockTimer = PUSH_START.rockSec;
  if (accurate) push.marks[beat] = 'good';
  return { type: 'push-tap', racerId: id, isPlayer, accurate, step: beat + 1 };
}

// A rival, or a player who lets the cart push itself, answers a beat the moment it sounds.
export function answerBeat(racer, beat, isGood) {
  if (!isGood) racer.push.marks[beat] = 'miss';
  return markTap(racer, beat, isGood);
}

// The player's own taps. secToGo counts down to GO and is below zero after it.
export function tapAlong(racer, secToGo, { pushTap, hopTap }, gearMods = {}) {
  const { push } = racer;
  const events = [];
  const lateBy = (beat) => beatAt(beat) - secToGo;
  push.marks.forEach((mark, beat) => {
    if (mark === null && lateBy(beat) > windowOf(beat, gearMods)) push.marks[beat] = 'miss';
  });
  const isTapped = (beat) => (beat === BEEPS ? hopTap : pushTap);
  const wasTapped = push.marks.findIndex((mark, beat) => mark === null && isTapped(beat) && Math.abs(lateBy(beat)) <= windowOf(beat, gearMods));
  if (wasTapped >= 0) {
    say(push, 'GOOD!');
    events.push(markTap(racer, wasTapped, true));
  } else if (pushTap && Number.isFinite(secToGo) && secToGo > 0) {
    const next = push.marks.indexOf(null);
    say(push, 'WAIT FOR THE BEEP');
    events.push(markTap(racer, Math.max(0, next), false));
  }
  return events;
}

export function beginStartRun(push) {
  push.mode = 'pushing';
  push.isBackOn = false;
  push.runLeft = PUSH_START.runSec;
  push.requireSpaceRelease = true;
}

export function beginPostSpinPush(push) {
  push.mode = 'pushing';
  push.isBackOn = true;
  push.runLeft = PUSH_START.backOnRunSec;
  push.requireSpaceRelease = true;
}

export function forceSeatImmediately(push) {
  push.mode = 'seated';
  push.vaultTimer = 0;
}

export function countGoodTaps(push, isHolding) {
  const taps = push.marks.filter((mark) => mark === 'good').length;
  return isHolding ? Math.max(1, taps) : taps;
}

function hopOn(racer, isHolding, gearMods) {
  const { push, id, isPlayer } = racer;
  push.mode = 'vaulting';
  push.vaultTimer = PUSH_START.vaultSec;
  const goodTaps = push.isBackOn ? 0 : countGoodTaps(push, isHolding);
  if (goodTaps > 0) {
    say(push, START_VERDICTS[goodTaps]);
    const { launchPerTap, launchSec, vaultSec } = PUSH_START;
    applyBoost(racer.drift, launchSec + vaultSec, launchPerTap * goodTaps * (gearMods.launchShare ?? 1), { fades: true });
  }
  return { type: 'push-hop', racerId: id, isPlayer, goodTaps, isBackOn: push.isBackOn, accurate: goodTaps === push.marks.length };
}

// Runs with the cart and hops on. Speed on foot comes from here, not from the wheels.
export function stepPushRun(racer, { dt, isHolding, hopTap, driftHeld, load = 0, gearMods = {} }) {
  const { push } = racer;
  push.rockTimer = Math.max(0, push.rockTimer - dt);
  push.verdictSec = Math.max(0, push.verdictSec - dt);
  if (push.mode === 'pushing') {
    const top = (push.isBackOn ? PUSH_START.backOnSpeed : PUSH_START.runSpeed) + (gearMods.fasterRun ?? 0);
    const wanted = top * (1 - load * CART.pushPenaltyPerLoad);
    racer.speed = Math.max(racer.speed, Math.min(wanted, racer.speed + PUSH_START.runAccel * dt));
    push.stridePhase += dt * (9 + racer.speed * 0.9);
    push.runLeft -= dt;
    if (push.runLeft <= 0 || (push.isBackOn && hopTap)) return hopOn(racer, isHolding, gearMods);
  } else if (push.mode === 'vaulting') {
    push.vaultTimer = Math.max(0, push.vaultTimer - dt);
    if (push.vaultTimer === 0) {
      push.mode = 'seated';
      return { type: 'push-seated', racerId: racer.id, isPlayer: racer.isPlayer };
    }
  } else if (push.requireSpaceRelease && !driftHeld) {
    push.requireSpaceRelease = false;
  }
  return null;
}

// What the push card shows, or null when there is nothing to tap along with.
export function readPushPrompt({ phase, gridTimer, raceElapsedSec, player: { push } }) {
  if (push.isBackOn || push.mode === 'seated' || (phase !== 'grid' && phase !== 'racing')) return null;
  const secToGo = phase === 'grid' ? gridTimer : -raceElapsedSec;
  const open = push.marks.indexOf(null);
  const current = open < 0 ? BEEPS : open;
  return {
    beats: BEEPS,
    done: [...push.marks],
    current,
    toNextBeatSec: secToGo - beatAt(current),
    beatGapSec: SIM.countdownBeepInterval,
    isHopStep: current === BEEPS,
    verdict: push.verdictSec > 0 ? push.verdict : '',
  };
}
