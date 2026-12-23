// What the game reads from outside (saved records, addresses) can only hold what the store knows,
// and notices and receipts say only what is true.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createBestTimes } from '../game/src/best-times.js';
import { getCupStandings } from '../game/src/cup-progress.js';
import { bindKey, cleanBindings, keyName, usualBindings } from '../game/src/key-bindings.js';
import { createRaceAnnouncer } from '../game/src/race-announcer.js';
import { createForgetfulStorage } from '../game/src/save-slot.js';
import { goalForSeed } from '../game/src/shopping-list.js';
import { SHOT_REPLAYS, parseReplayQuery } from '../game/src/shot-replays.js';
import { timeTrialPrintout } from '../game/src/time-trial-receipt.js';
import { MR_STACKLEBY, RACERS } from '../game/src/tuning.js';

test('saved keys must be real keys', () => {
  for (const code of ['<img src=x>', 'KeyÅ', 'NotAKey', 'Tab', 'F5', 'Escape', '']) {
    assert.deepEqual(cleanBindings({ ...usualBindings(), horn: [code] }), usualBindings());
    assert.deepEqual(bindKey(usualBindings(), 'horn', code).bindings, usualBindings());
  }
  for (const code of ['KeyJ', 'Digit4', 'NumpadAdd', 'Slash', 'PageUp', 'Enter']) {
    const { bindings } = bindKey(usualBindings(), 'horn', code);
    assert.deepEqual(cleanBindings(bindings), bindings);
    assert.match(keyName(code), /^[^<>&]+$/);
  }
});

test('a damaged Cup shows only the shoppers of the store', () => {
  const standings = getCupStandings({ points: { '<b>x</b>': 99, kit: 10, [MR_STACKLEBY.id]: 7 }, lastRaceTotals: { stranger: 5 } });
  assert.equal(standings.length, RACERS.length + 1);
  assert.equal(standings[0].id, 'kit');
});

test('any seed tears off a goal, and only whole numbers in an address count', () => {
  for (const seed of [0, 1, 2 ** 31, 2 ** 32 - 1, Number.MAX_SAFE_INTEGER]) assert.ok(goalForSeed(seed).id);
  assert.equal(parseReplayQuery('?replay=constructor').seed, SHOT_REPLAYS.cover.seed);
  for (const bad of ['1.5', '-3', '1e400', 'x', '99999999999999999999']) {
    const { seed, targetTicks } = parseReplayQuery(`?replay=cover&seed=${bad}&ticks=${bad}`);
    assert.deepEqual([seed, targetTicks], [SHOT_REPLAYS.cover.seed, SHOT_REPLAYS.cover.ticks]);
  }
});

const GHOST_TEXT = 'A'.repeat(16);

function printedAfter(times, run) {
  const filed = times.file('fresh-hall', false, run);
  const trial = { ...run, lapTimes: [run.lap, run.lap, run.lap], ...filed };
  return timeTrialPrintout({ trial, circuitName: 'FRESH HALL', totalDue: 0, rank: 1, standings: [] }).map(({ html }) => html).join('');
}

test('a time trial receipt claims only what happened', () => {
  const closed = createBestTimes(() => { throw new Error('storage is off'); });
  assert.match(printedAfter(closed, { time: 90, lap: 30, ghost: GHOST_TEXT }), /THIS VISIT ONLY.*GHOST OF THIS RUN/s);

  const times = createBestTimes(createForgetfulStorage());
  assert.match(printedAfter(times, { time: 3700, lap: 1200, ghost: '' }), /SAVED.*BEAT THIS TIME/s);
  assert.equal(times.get('fresh-hall', false).time, 3700);
  assert.match(printedAfter(times, { time: 3700, lap: 1200, ghost: GHOST_TEXT }), /LEVEL WITH YOUR BEST.*BEAT THIS TIME/s);
  assert.match(printedAfter(times, { time: 3699.999, lap: 1200, ghost: GHOST_TEXT }), /BY A HAIR.*GHOST OF THIS RUN/s);
  assert.match(printedAfter(times, { time: 3800, lap: 1250, ghost: GHOST_TEXT }), /\+100\.00S.*GHOST IS WAITING/s);
});

test('two album stamps in one tick are both filed, and a full cart shows its real load', () => {
  const filed = [];
  const toasts = [];
  const announce = createRaceAnnouncer({
    audio: new Proxy({}, { get: () => () => {} }),
    hud: { showToast: (...words) => toasts.push(words.join(' ')) },
    lapClock: {}, learned: {}, honk() {},
    stampAlbum: (goodId, variant) => {
      filed.push(`${goodId}:${variant}`);
      return filed.length === 1 ? { label: 'AIR HORN', onceWon: 'HONK IT NOW' } : null;
    },
  });
  const basket = { items: [{ goodId: 'watermelon' }], capacity: 20 };
  announce([
    { type: 'item-used', isPlayer: true, goodId: 'soda', label: 'FIZZ', lostPrice: 5 },
    { type: 'pickup', isPlayer: true, goodId: 'soda', price: 5 },
    { type: 'basket-full', isPlayer: true },
  ], { state: { player: { basket } } });
  assert.deepEqual(filed, ['soda:hit', 'soda:normal']);
  assert.ok(toasts.some((words) => words.includes('HONK IT NOW')));
  assert.ok(toasts.some((words) => /LOAD \d+\/20/.test(words) && !words.includes('20/20')));
});
