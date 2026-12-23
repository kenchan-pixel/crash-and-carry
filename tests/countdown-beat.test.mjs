// The drum beat of the countdown: the number on the screen, the ring, the ticks in between and the word for a tap.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnswerBook, readBeat, readTear, ringShare, slamSize, tickBetween } from '../game/src/countdown-beat.js';
import { createCircuit } from '../game/src/circuits/index.js';
import { createRaceSimulation } from '../game/src/race-rules.js';
import { SIM } from '../game/src/tuning.js';

const IDLE = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false, useItem: false });

// Plays the countdown and hands every tick's prompt and events to look(). taps: seconds at which DRIVE goes down.
function countDown(look, { taps = [], hop = null } = {}) {
  const sim = createRaceSimulation(createCircuit('fresh-hall'), { seed: 7 });
  for (let tick = 0; tick < 280; tick++) {
    const now = (tick + 1) * SIM.fixedDt;
    const isNow = (sec) => sec !== null && Math.abs(now - sec) < SIM.fixedDt / 2;
    const events = sim.step({ ...IDLE, pushTap: taps.some(isNow), hopTap: isNow(hop) });
    const push = sim.getHudSnapshot().pushPrompt;
    if (push) look(push, events, now);
  }
}

test('the big number changes on the very tick of the beep, whatever was tapped', () => {
  for (const taps of [[], [0.85, 1.65, 2.75], [0.5, 1.3]]) {
    let shown = -1;
    const slams = [];
    countDown((push, events) => {
      const { beat, sinceSec } = readBeat(push);
      const beep = events.find(({ type }) => type === 'countdown-beep');
      assert.equal(beat !== shown, Boolean(beep), `beat ${beat}`);
      if (beep) {
        assert.equal(beat, SIM.countdownBeeps - beep.step);
        assert.ok(sinceSec < SIM.fixedDt + 1e-6);
        slams.push(beat);
      }
      shown = beat;
    }, { taps });
    assert.deepEqual(slams, [0, 1, 2, 3]);
  }
});

test('a number is biggest on the beat and at rest long before the next, when the ring closes', () => {
  assert.ok(slamSize(0) > 1.6);
  assert.ok(slamSize(0.055) < 1 && slamSize(0.12) > 1);
  assert.equal(slamSize(0.3), 1);
  assert.equal(ringShare(0.8, 0.8), 1);
  assert.equal(ringShare(0, 0.8), 0);
  assert.equal(readTear({ beat: 1, sinceSec: 0 }, 3).tornBeat, 0);
  assert.equal(readTear({ beat: -1, sinceSec: 0 }, 3).share, 1);
  assert.deepEqual(readTear({ beat: 3, sinceSec: 2 }, 3), { tornBeat: 3, share: 1 });
});

test('the hi-hat counts in a beat ahead and ticks halfway between the beats, at any frame rate', () => {
  for (const fps of [20, 60, 144]) {
    const heard = [];
    let before = 0; // left over from the race before
    for (let left = 3.4; left > -0.2; left -= 1 / fps) {
      const tick = tickBetween(before, left, { beats: 3, beatGapSec: 0.8 });
      if (tick) heard.push([tick, left]);
      before = left;
    }
    assert.deepEqual(heard.map(([tick]) => tick), ['count-in', 'off-beat', 'off-beat', 'off-beat', 'off-beat']);
    [3.2, 2.8, 2, 1.2, 0.4].forEach((sec, i) => assert.ok(sec - heard[i][1] >= -1e-6 && sec - heard[i][1] <= 1 / fps + 1e-6));
  }
});

test('a tap is called GOOD, EARLY or LATE once, and the word is gone before the next beat', () => {
  const wordsFor = (hands) => {
    const book = createAnswerBook();
    const words = [];
    let last = null;
    countDown((push) => {
      const answer = book.read(push);
      if (answer && (!last || answer.atSec !== last.atSec)) words.push(`${answer.word} ${answer.beat}`);
      last = answer;
    }, hands);
    return words;
  };
  assert.deepEqual(wordsFor({ taps: [0.9, 1.9, 2.6], hop: 3.45 }), ['GOOD 0', 'GOOD 1', 'GOOD 2', 'GOOD 3']);
  assert.deepEqual(wordsFor({ taps: [0.6, 1.8, 2.6], hop: 3.4 }), ['EARLY 0', 'GOOD 1', 'GOOD 2', 'GOOD 3']);
  assert.deepEqual(wordsFor({ taps: [1, 1.8, 2.6] }), ['GOOD 0', 'GOOD 1', 'GOOD 2', 'LATE 3']);
  assert.deepEqual(wordsFor({}), ['LATE 0', 'LATE 1', 'LATE 2', 'LATE 3']);
});
