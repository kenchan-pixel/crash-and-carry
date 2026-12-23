// Flagship track specs and hazard timings for the four supermarket departments.

export const FRESH_HALL = Object.freeze({
  id: 'fresh-hall',
  name: 'FRESH HALL',
  subtitle: 'AISLE 1 PRODUCE RUN',
  targetLapSec: 34,
  trackHalfWidth: 7.4,
  expressHalfWidth: 2.6,
  valueHalfWidth: 3.0,
  wallHeight: 2.8,
  shelfSpacing: 3.0,
  gridRowSpacing: 4.1,
  gridColOffset: 1.85,
  pyramidLapTrigger: 2,
  pyramidMelonCount: 8,
  pyramidRollSec: 5.0,
});

export const FROZEN_VAULT = Object.freeze({
  id: 'frozen-vault',
  name: 'FROZEN VAULT',
  subtitle: 'AISLE 2 CHILLER LOOP',
  targetLapSec: 43,
  targetLength: 800,
  expressHalfWidth: 2.6,
  wallHeight: 2.8,
  shelfSpacing: 3.0,
  gridRowSpacing: 4.1,
  gridColOffset: 1.85,
  fogStartLap: 2,
});

export const LOADING_BAY = Object.freeze({
  id: 'loading-bay',
  name: 'LOADING BAY',
  subtitle: 'AISLE 3 FREIGHT DOCK',
  targetLapSec: 46,
  targetLength: 860,
  expressHalfWidth: 2.6,
  wallHeight: 3.0,
  shelfSpacing: 3.2,
  gridRowSpacing: 4.1,
  gridColOffset: 1.85,
  forkliftPeriodSec: 8.0,
  forkliftWarnSec: 1.5,
  conveyorBoostSpeed: 3.0,
});

export const CLOSING_BELL = Object.freeze({
  id: 'closing-bell',
  name: 'CLOSING BELL',
  subtitle: 'AISLE 4 11:58 FINALE',
  targetLapSec: 47,
  targetLength: 870,
  expressHalfWidth: 2.6,
  wallHeight: 2.9,
  shelfSpacing: 3.1,
  gridRowSpacing: 4.1,
  gridColOffset: 1.85,
  shutterLapHeights: [4.2, 3.6, 3.0],
  shutterLoadThresholds: [25, 15, 11],
  lightsOutLap: 2,
});
