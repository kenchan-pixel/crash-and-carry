// Top-left card: place out of eight, lap (or the seconds left of a SPREE), and the gap to the leader. The place
// jumps when it changes.

import { play, pop } from './card-motion.js';
import { findParts, ordinalSuffix, print } from './price-lettering.js';

export function createRacePositionCard(row) {
  row.innerHTML = `
    <div class="place-card paper-card" data-part="place">
      <span class="place-number" data-part="number"></span>
      <span class="place-suffix" data-part="suffix"></span>
      <span class="place-field" data-part="field"></span>
    </div>
    <div class="lap-card paper-card" data-part="lap"><span class="print-label" data-part="lapLabel"></span><span class="lap-number" data-part="lapNumber"></span></div>
    <div class="gap-tag paper-card" data-part="gap"></div>`;
  const parts = findParts(row);
  let shownRank = null;

  function update({ rank, racerCount, lap, totalLaps, gapText, lastBasket, spree }) {
    if (shownRank !== null && rank !== shownRank) {
      const ink = rank < shownRank ? 'var(--gold)' : 'var(--tomato)';
      pop(parts.number, rank < shownRank ? 1.45 : 0.75, 380);
      play(parts.place, [{ backgroundColor: ink }, { backgroundColor: ink, offset: 0.5 }, {}], 480);
    }
    shownRank = rank;
    print(parts.number, rank);
    print(parts.suffix, ordinalSuffix(rank));
    print(parts.field, `/${racerCount}`);
    print(parts.lapLabel, spree ? 'SECONDS' : 'LAP');
    print(parts.lapNumber, spree ? spree.secLeft : `${lap}/${totalLaps}`);
    print(parts.gap, gapText);
    parts.gap.classList.toggle('is-danger', Boolean(lastBasket?.playerInDanger));
    parts.place.classList.toggle('is-first', rank === 1);
    parts.lap.classList.toggle('is-final', spree ? spree.isLastCall : lap === totalLaps);
  }

  return { update, reset: () => { shownRank = null; } };
}
