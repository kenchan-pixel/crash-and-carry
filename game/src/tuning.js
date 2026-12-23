// Compatibility barrel re-exporting split tuning modules so existing callers stay unchanged.

export { PALETTE, HEX } from './store-palette.js';
export {
  SIM, CART, DRIFT, FIZZ, SLIPSTREAM, BOOST_PAD, COMEBACK_THROW, RAM,
  SHELF_REFILL_SEC, SPIN_AND_DROP, SURFACE, MULTIPLIER, EXPRESS_LANE, SMASH, RAMP, CAMERA,
} from './physics-tuning.js';
export { GOODS_CATALOG, GOLDEN_GOOD_MULTIPLIER } from './goods-catalog.js';
export { RACERS, MR_STACKLEBY } from './shopper-roster.js';
export { FRESH_HALL, FROZEN_VAULT, LOADING_BAY, CLOSING_BELL } from './department-specs.js';
