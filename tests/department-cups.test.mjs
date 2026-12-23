// The four department Cups: each runs through its own five tracks, beside the Cup through the whole store.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CIRCUIT_LIST } from '../game/src/circuits/index.js';
import { DEPARTMENTS } from '../game/src/circuits/departments.js';
import { CUP_SCHEDULE, createCupState, getCurrentCupEvent, recordCupRaceResult, sanitizeCupState } from '../game/src/cup-progress.js';

const STANDINGS = [{ id: 'kit', isPlayer: true, totalDue: 100 }];

test('a department Cup visits its five tracks in order, with the manager in the last race', () => {
  for (const { id } of DEPARTMENTS) {
    let cup = { ...createCupState(id), active: true };
    const visited = [];
    while (!cup.finished) {
      const event = getCurrentCupEvent(cup);
      visited.push(event.circuitId);
      assert.equal(Boolean(event.managerBoss), visited.length === 5);
      cup = recordCupRaceResult(cup, STANDINGS).cupState;
    }
    assert.deepEqual(visited, CIRCUIT_LIST.filter(({ departmentId }) => departmentId === id).map((track) => track.id));
    assert.equal(cup.points.kit, 50);
  }
});

test('Cups saved before there were department Cups go on as the store Cup', () => {
  const saved = sanitizeCupState({ active: true, raceIndex: 2, completedRaces: 2 });
  assert.equal(getCurrentCupEvent(saved), CUP_SCHEDULE[2]);
  assert.equal(sanitizeCupState({ cupId: '__proto__' }).cupId, 'store');
});
