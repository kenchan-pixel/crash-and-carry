// The push-start: tapping along with the countdown, what it is worth, and getting back on after a spin.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCircuit } from '../game/src/circuits/index.js';
import { beginPostSpinPush, createPushState, stepPushRun } from '../game/src/push-start.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { SIM } from '../game/src/tuning.js';

const IDLE = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false });
const BEATS_AT = [1, 1.8, 2.6, 3.4]; // seconds after the grid appears; the last one is GO

// Plays the first six seconds. taps: seconds at which DRIVE (or, for hop, DRIFT) goes down.
function start({ taps = [], hop = null, held = false, autoPush = false } = {}) {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 7 });
  const events = [];
  const beepsAt = [];
  let launch = null;
  for (let tick = 0; tick < 360; tick++) {
    const now = (tick + 1) * SIM.fixedDt;
    const isNow = (sec) => sec !== null && Math.abs(now - sec) < SIM.fixedDt / 2;
    const isRunning = sim.state.phase === 'racing';
    const heard = sim.step({ ...IDLE, throttle: held || isRunning ? 1 : 0, pushTap: taps.some(isNow), hopTap: isNow(hop), autoPush });
    for (const event of heard) {
      if (event.type === 'countdown-beep') beepsAt.push(now);
      if (event.type === 'push-hop' && event.isPlayer && !launch) launch = event;
      if (event.isPlayer) events.push(event);
    }
  }
  return { sim, events, beepsAt, launch, metres: sim.state.player.totalProgress };
}

test('the countdown leaves a second of quiet, then beeps three times 0.8 s apart and says GO', () => {
  const { beepsAt, events } = start();
  assert.equal(beepsAt.length, 4);
  beepsAt.forEach((sec, i) => assert.ok(Math.abs(sec - BEATS_AT[i]) < 0.03, `beat ${i + 1} at ${sec}`));
  assert.deepEqual(events.filter(({ type }) => type === 'push-beat').map(({ step, total }) => [step, total]), [[1, 4], [2, 4], [3, 4], [4, 4]]);
});

test('every tap on a beat makes the launch faster, and missing them all still starts the race', () => {
  const all = start({ taps: BEATS_AT.slice(0, 3).map((sec) => sec + 0.12), hop: BEATS_AT[3] - 0.1 });
  const two = start({ taps: BEATS_AT.slice(0, 2) });
  const none = start();
  assert.deepEqual([all, two, none].map(({ launch }) => launch.goodTaps), [4, 2, 1]);
  assert.equal(all.launch.accurate, true);
  assert.ok(all.metres > two.metres + 1 && two.metres > none.metres, `${all.metres} > ${two.metres} > ${none.metres}`);
  assert.ok(all.metres - none.metres < 16, 'a perfect start is a car length or three, not the race');
});

test('holding DRIVE is worth one good tap, automatic pushing three, and off the beat is worth nothing', () => {
  assert.equal(start({ held: true }).launch.goodTaps, 1);
  assert.equal(start({ autoPush: true }).launch.goodTaps, 3);
  const early = start({ taps: BEATS_AT.slice(0, 3).map((sec) => sec - 0.35) });
  assert.equal(early.launch.goodTaps, 1);
  assert.equal(early.events.filter(({ type, accurate }) => type === 'push-tap' && accurate === false).length, 3);
});

test('the push card hears about the beats while the doors are still shut', () => {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 7 });
  for (let tick = 0; tick < 60; tick++) sim.step({ ...IDLE, pushTap: tick === 59 });
  const prompt = sim.getHudSnapshot().pushPrompt;
  assert.deepEqual(prompt.done, ['good', null, null, null]);
  assert.equal(prompt.current, 1);
  assert.equal(prompt.beats, 3);
  assert.ok(Math.abs(prompt.toNextBeatSec - 0.8) < 0.03);
});

test('everybody runs behind the cart for about a second after GO, then hops on', () => {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 3 });
  while (sim.state.phase !== 'racing') sim.step(IDLE);
  for (let tick = 0; tick < 54; tick++) sim.step({ ...IDLE, throttle: 1 });
  assert.ok(sim.state.racers.every(({ push }) => push.mode === 'pushing'));
  assert.ok(sim.state.racers.every(({ speed }) => speed > 7));
  for (let tick = 0; tick < 36; tick++) sim.step({ ...IDLE, throttle: 1 });
  assert.ok(sim.state.racers.every(({ push }) => push.mode === 'seated'));
});

test('after a spin the shopper is back on in 0.7 s, or in half that with a press of DRIFT', () => {
  const racer = { id: 'kit', isPlayer: true, speed: 0, push: createPushState() };
  const sit = (press) => {
    beginPostSpinPush(racer.push);
    for (let tick = 1; tick < 100; tick++) {
      stepPushRun(racer, { dt: SIM.fixedDt, hopTap: press && tick === 1, driftHeld: press });
      if (racer.push.mode === 'seated') return tick * SIM.fixedDt;
    }
    return Infinity;
  };
  assert.ok(Math.abs(sit(false) - 0.7) < 0.05);
  assert.ok(Math.abs(sit(true) - 0.35) < 0.05);
});
