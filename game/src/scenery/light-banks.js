// Closing Bell after hours: the shop lights go out one bank at a time across the hall while the shopper
// laps it. The last bank, over the checkout, always stays on, and dark never means unreadable.

import { layOutLightBanks, setLightsOut } from '../halftone-print.js';

const BANKS = 6;
const BANKS_PER_LAP = 4;
const DARKNESS = 0.58;

// Share of its light the next bank has lost, `since` laps-worth after its turn came: a stutter, then dark.
function stutter(since) {
  if (since < 0.05) return 1;
  if (since < 0.09) return 0.2;
  return 1;
}

export function createLightBanks(circuit, bounds, lamps) {
  // Count the banks from the wall farthest from the checkout, so the finish is the last place lit.
  const checkout = circuit.spline.sampleAtS(0);
  const startsLeft = checkout.x > bounds.x;
  const startX = bounds.x + (startsLeft ? -0.5 : 0.5) * bounds.width;
  const bankWidth = (startsLeft ? 1 : -1) * (bounds.width / BANKS);
  layOutLightBanks(startX, bankWidth);
  let shown = -1;

  function banksOffAt(progressLaps) {
    const turn = (progressLaps - (circuit.lightsOutLap - 1)) * BANKS_PER_LAP;
    if (turn <= 0) return 0;
    if (turn >= BANKS - 1) return BANKS - 1;
    return Math.floor(turn) + stutter(turn % 1);
  }

  return {
    // `progressLaps` counts laps driven: 1.5 is half way round lap two.
    update(progressLaps) {
      const banksOff = banksOffAt(progressLaps);
      if (banksOff === shown) return;
      shown = banksOff;
      setLightsOut(banksOff, DARKNESS);
      lamps.switchOff((x) => Math.floor((x - startX) / bankWidth) < Math.round(banksOff));
    },
  };
}
