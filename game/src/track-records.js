// The highest TOTAL DUE on every track, each way round, and the grade it earns. Quick races and Cup races count.
// The marks are the same on all tracks: a first-timer is around D, a clean win with a full cart is an A.

import { CIRCUIT_LIST } from './circuits/index.js';
import { trackKey } from './best-times.js';
import { savedNumber } from './save-slot.js';

export const GRADES = Object.freeze([
  Object.freeze({ letter: 'S', from: 1200 }),
  Object.freeze({ letter: 'A', from: 900 }),
  Object.freeze({ letter: 'B', from: 600 }),
  Object.freeze({ letter: 'C', from: 300 }),
  Object.freeze({ letter: 'D', from: 1 }),
]);

const TRACK_KEYS = CIRCUIT_LIST.flatMap(({ id }) => [trackKey(id, false), trackKey(id, true)]);
export const RACES_TO_GRADE = TRACK_KEYS.length;

export const gradeOf = (total) => GRADES.find(({ from }) => total >= from)?.letter ?? null;

// The lowest grade still above this total, or null at the top.
export const nextGrade = (total) => GRADES.findLast(({ from }) => from > total) ?? null;

export function cleanTrackTotals(raw) {
  const totals = {};
  for (const key of TRACK_KEYS) {
    const total = Math.round(savedNumber(raw?.[key]));
    if (total > 0 && Number.isFinite(total)) totals[key] = total;
  }
  return totals;
}

export const bestTotalOn = (progress, circuitId, reverse = false) => progress.trackTotals?.[trackKey(circuitId, reverse)] ?? 0;

export const countGraded = (progress) => Object.keys(progress.trackTotals ?? {}).length;

// Files a total and says how it compares. `trackTotals` is what to save.
export function fileTrackTotal(progress, { circuitId, reverse }, total) {
  const before = bestTotalOn(progress, circuitId, reverse);
  const best = Math.max(before, total);
  return {
    trackTotals: { ...progress.trackTotals, ...(best > 0 && { [trackKey(circuitId, reverse)]: best }) },
    trackRecord: { grade: gradeOf(total), next: nextGrade(best), best, isNew: total > before },
  };
}

export const gradeStamp = (total) => {
  const letter = gradeOf(total);
  return letter ? `<strong class="grade-stamp is-grade-${letter.toLowerCase()}" aria-label="GRADE ${letter}">${letter}</strong>` : '';
};
