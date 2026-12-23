// The Cups: five races each, one through the whole store and one per department. Schedules, points and saved state.

import { DEPARTMENTS } from './circuits/departments.js';
import { CIRCUIT_LIST } from './circuits/index.js';
import { savedNumber } from './save-slot.js';
import { MR_STACKLEBY, RACERS } from './tuning.js';

export const CUP_SCHEDULE = Object.freeze([
  Object.freeze({ index: 0, circuitId: 'fresh-hall', reverse: false, label: 'RACE 1 · FRESH HALL' }),
  Object.freeze({ index: 1, circuitId: 'frozen-vault', reverse: false, label: 'RACE 2 · FROZEN VAULT' }),
  Object.freeze({ index: 2, circuitId: 'loading-bay', reverse: false, label: 'RACE 3 · LOADING BAY' }),
  Object.freeze({ index: 3, circuitId: 'fresh-hall', reverse: true, label: 'RACE 4 · FRESH HALL REV' }),
  Object.freeze({ index: 4, circuitId: 'closing-bell', reverse: false, label: 'RACE 5 · CLOSING BELL', managerBoss: true }),
]);

export const STORE_CUP = 'store';

// A department's Cup runs through its five tracks, and Mr Stackleby drives in the last race there too.
const SCHEDULES = new Map([
  [STORE_CUP, CUP_SCHEDULE],
  ...DEPARTMENTS.map(({ id }) => [
    id,
    CIRCUIT_LIST.filter(({ departmentId }) => departmentId === id).map((track, index) => ({
      index, circuitId: track.id, reverse: false, label: `RACE ${index + 1} · ${track.name}`, managerBoss: index === CUP_SCHEDULE.length - 1,
    })),
  ]),
]);

export const CUP_POINTS = Object.freeze([10, 7, 5, 4, 3, 2, 1, 0]);

const SHOPPER_IDS = new Set([...RACERS, MR_STACKLEBY].map(({ id }) => id));

// Only shoppers of this store can hold Cup points, whatever a damaged save says.
function sanitizeScoreMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, val] of Object.entries(raw)) {
    if (!SHOPPER_IDS.has(key)) continue;
    const n = Math.round(savedNumber(val));
    if (Number.isFinite(n) && n >= 0) {
      out[key] = n;
    }
  }
  return out;
}

export function createCupState(cupId = STORE_CUP) {
  return {
    cupId,
    active: false,
    raceIndex: 0,
    points: {},
    lastRaceTotals: {},
    completedRaces: 0,
    finished: false,
  };
}

export function sanitizeCupState(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const totalRaces = CUP_SCHEDULE.length;
  const completedRaces = Math.max(0, Math.min(totalRaces, Math.floor(savedNumber(src.completedRaces) || 0)));
  const finished = Boolean(src.finished) || completedRaces >= totalRaces;
  const rawIdx = Math.floor(savedNumber(src.raceIndex) || 0);
  const raceIndex = Math.max(0, Math.min(totalRaces - 1, rawIdx));
  return {
    cupId: SCHEDULES.has(src.cupId) ? src.cupId : STORE_CUP,
    active: Boolean(src.active),
    raceIndex,
    points: sanitizeScoreMap(src.points),
    lastRaceTotals: sanitizeScoreMap(src.lastRaceTotals),
    completedRaces,
    finished,
  };
}

export function getCurrentCupEvent(cupState) {
  const state = sanitizeCupState(cupState);
  const idx = Math.max(0, Math.min(CUP_SCHEDULE.length - 1, state.raceIndex));
  return SCHEDULES.get(state.cupId)[idx];
}

export function getCupStandings(cupState, roster) {
  const state = sanitizeCupState(cupState);
  const knownById = new Map();
  for (const r of RACERS) knownById.set(r.id, r);
  knownById.set(MR_STACKLEBY.id, MR_STACKLEBY);

  const byId = new Map();
  const baseRoster = Array.isArray(roster) && roster.length > 0 ? roster : RACERS;

  for (const entry of baseRoster) {
    if (!entry || !entry.id) continue;
    const id = String(entry.id);
    const known = knownById.get(id);
    byId.set(id, {
      id,
      name: entry.name || known?.name || id.toUpperCase(),
      number: Number.isFinite(Number(entry.number)) ? Number(entry.number) : (known?.number ?? 0),
      isPlayer: Boolean(entry.isPlayer ?? known?.isPlayer),
    });
  }

  for (const id of Object.keys(state.points)) {
    if (!byId.has(id)) {
      const known = knownById.get(id);
      byId.set(id, {
        id,
        name: known?.name || id.toUpperCase(),
        number: known?.number ?? 0,
        isPlayer: Boolean(known?.isPlayer || id === 'kit'),
      });
    }
  }
  for (const id of Object.keys(state.lastRaceTotals)) {
    if (!byId.has(id)) {
      const known = knownById.get(id);
      byId.set(id, {
        id,
        name: known?.name || id.toUpperCase(),
        number: known?.number ?? 0,
        isPlayer: Boolean(known?.isPlayer || id === 'kit'),
      });
    }
  }

  const rows = [];
  for (const meta of byId.values()) {
    rows.push({
      id: meta.id,
      name: meta.name,
      number: meta.number,
      isPlayer: meta.isPlayer,
      cupPoints: state.points[meta.id] || 0,
      lastTotalDue: state.lastRaceTotals[meta.id] || 0,
    });
  }

  rows.sort((a, b) => {
    if (b.cupPoints !== a.cupPoints) return b.cupPoints - a.cupPoints;
    if (b.lastTotalDue !== a.lastTotalDue) return b.lastTotalDue - a.lastTotalDue;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.number - b.number;
  });

  return rows;
}

export function recordCupRaceResult(cupState, standings) {
  const prev = sanitizeCupState(cupState);
  const nextPoints = { ...prev.points };
  const nextLastTotals = { ...prev.lastRaceTotals };
  const list = Array.isArray(standings) ? standings : [];

  const rosterMap = new Map();
  for (const r of RACERS) {
    rosterMap.set(r.id, {
      id: r.id,
      name: r.name,
      number: r.number,
      isPlayer: false, // whoever the standings say is being driven
    });
  }

  list.forEach((entry, rankIdx) => {
    if (!entry) return;
    const isStackleby = entry.id === MR_STACKLEBY.id || Number(entry.number) === MR_STACKLEBY.number;
    const id = entry.id ? String(entry.id) : (isStackleby ? MR_STACKLEBY.id : (entry.isPlayer ? 'kit' : `racer_${rankIdx}`));
    const award = CUP_POINTS[rankIdx] ?? 0;
    nextPoints[id] = (nextPoints[id] || 0) + award;
    nextLastTotals[id] = Math.max(0, Math.round(Number(entry.totalDue) || 0));

    rosterMap.set(id, {
      id,
      name: entry.name || rosterMap.get(id)?.name || (isStackleby ? MR_STACKLEBY.name : id.toUpperCase()),
      number: Number.isFinite(Number(entry.number))
        ? Number(entry.number)
        : (rosterMap.get(id)?.number ?? (isStackleby ? MR_STACKLEBY.number : 0)),
      isPlayer: Boolean(entry.isPlayer ?? rosterMap.get(id)?.isPlayer),
    });
  });

  const completedRaces = Math.min(CUP_SCHEDULE.length, prev.completedRaces + 1);
  const finished = completedRaces >= CUP_SCHEDULE.length;
  const raceIndex = finished
    ? CUP_SCHEDULE.length - 1
    : Math.min(CUP_SCHEDULE.length - 1, completedRaces);

  const nextState = sanitizeCupState({
    cupId: prev.cupId,
    active: true,
    raceIndex,
    points: nextPoints,
    lastRaceTotals: nextLastTotals,
    completedRaces,
    finished,
  });

  const cupStandings = getCupStandings(nextState, Array.from(rosterMap.values()));

  return {
    cupState: nextState,
    standings: cupStandings,
  };
}
