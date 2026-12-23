// Best TIME TRIAL time, best lap and ghost for every department and direction. They have a saved record of
// their own, so a damaged one can never touch stamps, Cup or album, and one bad entry loses only itself.

import { CIRCUIT_LIST } from './circuits/index.js';
import { createSaveSlot } from './save-slot.js';
import { isGhostText } from './time-ghost.js';

export const TIMES_KEY = 'crash_and_carry_times_v1';

export const trackKey = (circuitId, reverse) => `${circuitId}${reverse ? ':reverse' : ''}`;

const TRACK_KEYS = CIRCUIT_LIST.flatMap(({ id }) => [trackKey(id, false), trackKey(id, true)]);
const isTime = (value) => Number.isFinite(value) && value > 0;

export function cleanTimes(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  const times = {};
  for (const key of TRACK_KEYS) {
    const entry = saved[key];
    if (!isTime(entry?.time) || !isTime(entry.lap)) continue;
    times[key] = { time: entry.time, lap: entry.lap, ghost: isGhostText(entry.ghost) ? entry.ghost : '' };
  }
  return times;
}

export function createBestTimes(openStorage) {
  const slot = createSaveSlot(TIMES_KEY, cleanTimes, openStorage);

  function get(circuitId, reverse) {
    return slot.load()[trackKey(circuitId, reverse)] ?? null;
  }

  // Keeps what is faster of this run and the record. The ghost always belongs to the best whole run.
  // isKept: the record outlives this visit. hasGhost: there is a ghost to race next time.
  function file(circuitId, reverse, { time, lap, ghost }) {
    const before = get(circuitId, reverse);
    const isNewTime = !before || time < before.time;
    const isNewLap = !before || lap < before.lap;
    if (isNewTime || isNewLap) {
      const run = isNewTime ? { time, ghost } : before;
      slot.store({ ...slot.load(), [trackKey(circuitId, reverse)]: { ...run, lap: isNewLap ? lap : before.lap } });
    }
    return { before, isNewTime, isNewLap, isKept: slot.isKeptAfterVisit(), hasGhost: Boolean(get(circuitId, reverse)?.ghost) };
  }

  return { get, file };
}
