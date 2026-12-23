import test from 'node:test';
import assert from 'node:assert/strict';

import { cleanSettings, createPlayerSettings, SETTINGS_KEY } from '../game/src/player-settings.js';
import { cleanProgress, createShopperProgress, PROGRESS_KEY } from '../game/src/shopper-progress.js';

const SAVED_PROGRESS = JSON.stringify({ totalStamps: 42, cup: { active: true, raceIndex: 2, completedRaces: 2 } });

function mockStorage(records = {}) {
  return {
    records,
    isBlocked: false,
    getItem(key) {
      if (this.isBlocked) throw new Error('SecurityError');
      return this.records[key] ?? null;
    },
    setItem(key, text) {
      if (this.isBlocked) throw new Error('SecurityError');
      this.records[key] = text;
    },
  };
}

test('damaged settings reset only the settings: stamps and Cup survive the next save', () => {
  const storage = mockStorage({ [SETTINGS_KEY]: '{oops', [PROGRESS_KEY]: SAVED_PROGRESS });
  const settings = createPlayerSettings({ onChange() {}, openStorage: () => storage });
  const progress = createShopperProgress(() => storage);
  assert.equal(settings.get().quality, 'high');
  progress.save({ bestTotalDue: 500 });
  const saved = JSON.parse(storage.records[PROGRESS_KEY]);
  assert.equal(saved.totalStamps, 42);
  assert.equal(saved.cup.raceIndex, 2);
  assert.equal(saved.bestTotalDue, 500);
});

test('damaged progress resets itself and can be saved again', () => {
  const storage = mockStorage({ [PROGRESS_KEY]: '][' });
  const progress = createShopperProgress(() => storage);
  assert.equal(progress.load().totalStamps, 0);
  progress.save({ totalStamps: 3 });
  assert.equal(JSON.parse(storage.records[PROGRESS_KEY]).totalStamps, 3);
});

test('progress that could not be read is never written over, even once storage opens again', () => {
  const storage = mockStorage({ [PROGRESS_KEY]: SAVED_PROGRESS });
  storage.isBlocked = true;
  const progress = createShopperProgress(() => storage);
  progress.save({ totalStamps: 1 });
  storage.isBlocked = false;
  progress.save({ wins: 1 });
  assert.equal(storage.records[PROGRESS_KEY], SAVED_PROGRESS);
  assert.equal(progress.load().totalStamps, 1);
  assert.equal(progress.isKeptAfterVisit(), false);
});

test('a refused write keeps the record in memory and is retried on the next save', () => {
  const storage = mockStorage({ [PROGRESS_KEY]: SAVED_PROGRESS });
  const progress = createShopperProgress(() => storage);
  progress.load();
  storage.isBlocked = true;
  progress.save({ wins: 2 });
  assert.equal(progress.load().wins, 2);
  assert.equal(progress.isKeptAfterVisit(), false);
  storage.isBlocked = false;
  progress.save({ racesCompleted: 5 });
  const saved = JSON.parse(storage.records[PROGRESS_KEY]);
  assert.deepEqual([saved.totalStamps, saved.wins, saved.racesCompleted], [42, 2, 5]);
});

// Every field of a record in turn is replaced by things JSON can hold and Number() may choke on.
function damagedCopies(record) {
  const copies = [];
  const walk = (node, path) => {
    for (const key of Object.keys(node)) {
      for (const junk of [{ toString: 0 }, { valueOf: 1, toString: 2 }, [[{ toString: 0 }]], null, true, '<b>', -1]) {
        const copy = structuredClone(record);
        path.reduce((at, step) => at[step], copy)[key] = junk;
        copies.push([[...path, key].join('.'), copy]);
      }
      if (node[key] && typeof node[key] === 'object') walk(node[key], [...path, key]);
    }
  };
  walk(record, []);
  return copies;
}

test('one damaged field costs that field only, never the stamps, the wins or the settings around it', () => {
  const progress = cleanProgress({ totalStamps: 18, wins: 4, racesCompleted: 9, trackTotals: { 'fresh-hall': 700, 'milk-run': 500 }, cup: { active: true, points: { kit: 10 }, lastRaceTotals: { kit: 700 } } });
  const damaged = damagedCopies(progress);
  assert.ok(damaged.length > 500);
  for (const [field, copy] of damaged) {
    const read = createShopperProgress(() => mockStorage({ [PROGRESS_KEY]: JSON.stringify(copy) })).load();
    if (field !== 'wins') assert.equal(read.wins, 4, field);
    if (!/^(carts|chosenCart)/.test(field)) assert.equal(read.totalStamps, 18, field);
    if (!field.startsWith('trackTotals')) assert.equal(read.trackTotals['milk-run'], 500, field);
  }
  for (const [field, copy] of damagedCopies(cleanSettings({ quality: 'low' }))) {
    if (field !== 'quality') assert.equal(createPlayerSettings({ onChange() {}, openStorage: () => mockStorage({ [SETTINGS_KEY]: JSON.stringify(copy) }) }).get().quality, 'low', field);
  }
});
