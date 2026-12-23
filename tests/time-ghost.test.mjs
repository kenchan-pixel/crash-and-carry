// TIME TRIAL: the run is timed right, the ghost retraces it, and saved times survive damage.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUIT_LIST, createCircuit } from '../game/src/circuits/index.js';
import { TIMES_KEY, cleanTimes, createBestTimes, trackKey } from '../game/src/best-times.js';
import { stopwatch } from '../game/src/price-lettering.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { createForgetfulStorage } from '../game/src/save-slot.js';
import { createScriptedInputProvider } from '../game/src/shot-replays.js';
import { GHOST, createGhostRecorder, createGhostRun, isGhostText } from '../game/src/time-ghost.js';
import { TIME_TRIAL, createTimeTrial, fileTimeTrial } from '../game/src/time-trial.js';

const DT = 1 / 60;

function driveTrial(circuit, { style = 'finish', rules = createTimeTrial(), onTick } = {}) {
  const sim = createRaceSimulation(circuit, { seed: TIME_TRIAL.seed, houseRules: rules });
  const pressKeys = createScriptedInputProvider(style);
  for (let tick = 0; tick < 18000 && sim.state.phase !== 'finished'; tick++) {
    sim.step(pressKeys(sim), DT);
    if (sim.state.phase !== 'grid') onTick?.(sim);
  }
  assert.equal(sim.state.phase, 'finished');
  return sim;
}

test('a time trial is three laps alone, and its laps add up to its time', () => {
  for (const { id } of CIRCUIT_LIST) {
    for (const reverse of [false, true]) {
      const sim = driveTrial(createCircuit(id, { reverse }), { onTick: ({ state }) => assert.equal(state.racers.length, 1) });
      const { trial, mode, rank } = sim.getReceiptData();
      assert.equal(mode, 'time-trial');
      assert.equal(rank, 1);
      assert.equal(trial.lapTimes.length, 3);
      assert.ok(Math.abs(trial.lapTimes.reduce((a, b) => a + b) - trial.time) < 1e-9);
      assert.equal(trial.lap, Math.min(...trial.lapTimes));
      assert.ok(isGhostText(trial.ghost));
      assert.ok(sim.checkConservation().balanced);
    }
  }
});

test('the ghost drives the recorded run again: same place, same nose, no time gap', () => {
  for (const [id, reverse, style] of [['fresh-hall', false, 'express'], ['frozen-vault', true, 'finish'], ['closing-bell', false, 'cover']]) {
    const circuit = createCircuit(id, { reverse });
    const path = [];
    const sim = driveTrial(circuit, {
      style,
      onTick: ({ state: { raceElapsedSec, player: p } }) => path.push({
        sec: raceElapsedSec, x: p.x, z: p.z, progress: p.totalProgress, heading: p.heading - p.drift.visualSlipRad + p.spinVisualAngle, speed: p.speed, spinning: p.spinTimer > 0,
      }),
    });
    const run = createGhostRun(sim.getReceiptData().trial.ghost, circuit.spline);
    // A hard wall hit throws a cart metres in one tick or stops it dead. The ghost glides over that moment.
    const thrownAt = path.filter(({ x, z, speed }, i) => i > 0 && (Math.hypot(x - path[i - 1].x, z - path[i - 1].z) > 1 || path[i - 1].speed - speed > 12)).map(({ sec }) => sec);
    assert.ok(thrownAt.length < 10, `${id}: thrown ${thrownAt.length} times`);
    let worstGap = 0;
    let noseOff = 0;
    let placeOff = 0;
    for (const { sec, x, z, heading, spinning } of path) {
      const pose = run.poseAt(sec);
      if (!pose) continue;
      const off = Math.hypot(pose.x - x, pose.z - z);
      placeOff += off;
      if (!thrownAt.some((throwSec) => Math.abs(throwSec - sec) < 0.25)) assert.ok(off < 1, `${id} ${sec}: ${off} m off`);
      const turn = Math.atan2(Math.sin(pose.heading - heading), Math.cos(pose.heading - heading));
      if (!spinning && Math.abs(turn) > 0.2) noseOff += 1; // a drift that lets go snaps straight between two samples
    }
    assert.ok(noseOff < path.length * 0.03, `${id}: nose off in ${noseOff} of ${path.length} ticks`);
    assert.ok(placeOff / path.length < 0.06, `${id}: ${placeOff / path.length} m off on average`);
    for (const { sec, progress } of path) if (sec > 3) worstGap = Math.max(worstGap, Math.abs(run.gapAt(progress, sec) ?? 0));
    assert.ok(worstGap < 0.5, `${id}: gap to itself ${worstGap}`);
    assert.equal(run.poseAt(run.lastSec + 1), null);
  }
});

test('a ghost knows who is ahead and does not change the race', () => {
  const circuit = createCircuit('fresh-hall');
  const first = driveTrial(circuit).getReceiptData().trial;
  const ghost = createGhostRun(first.ghost, circuit.spline);
  const second = driveTrial(circuit, { rules: createTimeTrial({ best: { time: first.time, lap: first.lap }, ghost }) });
  assert.deepEqual(second.getReceiptData().trial, first);
  assert.ok(ghost.gapAt(200, 60) > 0, 'late at 200 m is behind');
  assert.ok(ghost.gapAt(200, 1) < 0, 'early at 200 m is ahead');
});

test('a ghost is small and stops growing at its cap', () => {
  const recorder = createGhostRecorder();
  for (let tick = 0; tick < 60 * 600; tick++) recorder.note(tick * DT, { x: 5, z: -900.4, heading: -7 });
  assert.equal(recorder.text().length, GHOST.mostSamples * 8);
  assert.ok(isGhostText(recorder.text()));
  const pose = createGhostRun(recorder.text(), createCircuit('fresh-hall').spline).poseAt(10);
  assert.ok(Math.abs(pose.x - 5) < 0.01 && Math.abs(pose.z + 900.4) < 0.01);
  assert.ok(Math.abs(Math.sin(pose.heading) - Math.sin(-7)) < 0.01);
});

test('damaged ghosts are refused', () => {
  for (const bad of [null, 7, '', 'AAAAAAAA', 'AAAAAAA', 'A'.repeat(17), `${'A'.repeat(15)}<`, `${'A'.repeat(15)}\n`, 'A'.repeat(8 * (GHOST.mostSamples + 1))]) {
    assert.equal(isGhostText(bad), false);
    assert.equal(createGhostRun(bad, null), null);
  }
});

test('best time, best lap and ghost are kept per department and direction', () => {
  const openStorage = createForgetfulStorage();
  const times = createBestTimes(openStorage);
  const run = (time, lap, letter) => ({ time, lap, ghost: letter.repeat(16) });
  assert.equal(times.get('fresh-hall', false), null);
  assert.deepEqual(times.file('fresh-hall', false, run(90, 29, 'A')), { before: null, isNewTime: true, isNewLap: true, isKept: true, hasGhost: true });
  times.file('fresh-hall', true, run(95, 31, 'B'));
  times.file('fresh-hall', false, run(92, 28, 'C')); // slower run, faster lap: the ghost stays
  assert.deepEqual(times.get('fresh-hall', false), run(90, 28, 'A'));
  times.file('fresh-hall', false, run(88, 29.5, 'D')); // faster run, slower lap
  const reopened = createBestTimes(openStorage);
  assert.deepEqual(reopened.get('fresh-hall', false), run(88, 28, 'D'));
  assert.deepEqual(reopened.get('fresh-hall', true), run(95, 31, 'B'));
});

test('damaged times lose only themselves', () => {
  const good = { time: 90, lap: 29, ghost: 'A'.repeat(16) };
  const cleaned = cleanTimes({
    [trackKey('fresh-hall', false)]: good,
    [trackKey('fresh-hall', true)]: { time: 'fast', lap: 1 },
    [trackKey('loading-bay', false)]: { ...good, ghost: '<b>' },
    [trackKey('loading-bay', true)]: { ...good, lap: -4 },
    [trackKey('frozen-vault', false)]: null,
    somewhere: good,
  });
  assert.deepEqual(cleaned, { 'fresh-hall': good, 'loading-bay': { ...good, ghost: '' } });
  for (const broken of [null, 3, 'x', []]) assert.deepEqual(cleanTimes(broken), {});

  const openStorage = createForgetfulStorage();
  openStorage().setItem(TIMES_KEY, '{oops');
  openStorage().setItem('crash_and_carry_progress', 'untouched');
  const times = createBestTimes(openStorage);
  assert.equal(times.get('fresh-hall', false), null);
  times.file('fresh-hall', false, good);
  assert.deepEqual(times.get('fresh-hall', false), good);
  assert.equal(openStorage().getItem('crash_and_carry_progress'), 'untouched');
});

test('a filed trial tells the receipt what was beaten', () => {
  const times = createBestTimes(createForgetfulStorage());
  const sim = driveTrial(createCircuit('fresh-hall'));
  const first = fileTimeTrial(sim, times, 'fresh-hall', false);
  assert.equal(first.trial.before, null);
  assert.equal(first.trial.isNewTime, true);
  const again = fileTimeTrial(sim, times, 'fresh-hall', false);
  assert.equal(again.trial.isNewTime, false);
  assert.equal(again.trial.before.time, first.trial.time);
});

test('stopwatch prints minutes, seconds and hundredths', () => {
  assert.equal(stopwatch(91.216), '1:31.22');
  assert.equal(stopwatch(59.999), '1:00.00');
  assert.equal(stopwatch(8.04, 1), '0:08.0');
});
