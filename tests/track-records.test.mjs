import test from 'node:test';
import assert from 'node:assert/strict';
import { fileRaceResult } from '../game/src/race-results.js';
import { cleanProgress } from '../game/src/shopper-progress.js';
import { bestTotalOn, cleanTrackTotals, countGraded, gradeOf, nextGrade } from '../game/src/track-records.js';

test('A total earns the grade whose mark it reaches', () => {
  assert.deepEqual([0, 1, 299, 300, 600, 899, 900, 1200, 2000].map(gradeOf), [null, 'D', 'D', 'C', 'B', 'B', 'A', 'S', 'S']);
  assert.equal(nextGrade(975).letter, 'S');
  assert.equal(nextGrade(0).letter, 'D');
  assert.equal(nextGrade(1500), null);
});

test('Only a better total replaces the record of a track, and each direction has its own', () => {
  let progress = cleanProgress(null);
  const menus = { loadProgress: () => progress, saveProgress: (patch) => (progress = cleanProgress({ ...progress, ...patch })) };
  const race = (totalDue, track) => fileRaceResult({ getReceiptData: () => ({ totalDue, totalStamps: 0, rank: 1 }) }, menus, false, track).trackRecord;
  const milk = { circuitId: 'milk-run', reverse: false };
  assert.deepEqual(race(700, milk), { grade: 'B', next: { letter: 'A', from: 900 }, best: 700, isNew: true });
  assert.deepEqual(race(400, milk), { grade: 'C', next: { letter: 'A', from: 900 }, best: 700, isNew: false });
  assert.equal(race(1250, { ...milk, reverse: true }).grade, 'S');
  assert.equal(race(9999, null), null, 'a mode with other rules is not graded');
  assert.deepEqual([bestTotalOn(progress, 'milk-run'), bestTotalOn(progress, 'milk-run', true), countGraded(progress)], [700, 1250, 2]);
});

test('A damaged save keeps its good records only', () => {
  assert.deepEqual(cleanTrackTotals({ 'milk-run': 812.4, 'cold-fish': '<b>', nowhere: 900, 'hard-cheese': -5, 'fresh-hall': Infinity }), { 'milk-run': 812 });
  assert.deepEqual(cleanTrackTotals('x'), {});
  assert.deepEqual(cleanTrackTotals(null), {});
});
