// Three pips that fill while a drift is held: one per boost tier, in the ink of the sparks at the wheels.

import { DRIFT } from './tuning.js';

export function createDriftMeter(card) {
  card.innerHTML = `<span class="print-label">DRIFT</span>${'<span class="drift-pip"><i></i></span>'.repeat(DRIFT.tierTimes.length)}`;
  const fills = [...card.querySelectorAll('i')];

  function update(drift) {
    card.hidden = !drift.active;
    if (!drift.active) return;
    card.dataset.tier = drift.tier;
    fills.forEach((fill, i) => {
      const from = DRIFT.tierTimes[i - 1] ?? 0;
      const filled = (drift.chargeSec - from) / (DRIFT.tierTimes[i] - from);
      fill.style.transform = `scaleX(${Math.max(0, Math.min(1, filled)).toFixed(2)})`;
    });
  }

  return { update };
}
