import test from 'node:test';
import assert from 'node:assert/strict';

import { createPlayerSettings, SETTINGS_KEY } from '../game/src/player-settings.js';
import { createShopperProgress, PROGRESS_KEY } from '../game/src/shopper-progress.js';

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
