// What wins this race from here, right under the place on the road: the money the player is short of the richest
// cart, or how far ahead of it they are. Fifth on the road with a full cart can still win at the till.

import { pop } from './card-motion.js';
import { shortName, dollars, findParts, print, times } from './price-lettering.js';
import { MULTIPLIER } from './tuning.js';

const HOLD_SEC = 0.6; // totals jump about: a line stays long enough to be read
const EASY_GRAB = 90; // dollars of goods somebody can still pick up on the way

// totals: the rows of live-totals.js. Returns the place at the till and the three lettered parts of the card.
export function standAtTill(totals) {
  const me = totals.find(({ racer }) => racer.isPlayer);
  const rivals = totals.filter((entry) => entry !== me);
  const rank = 1 + rivals.filter(({ total }) => total > me.total).length;
  const best = rivals.reduce((top, entry) => (entry.total > top.total ? entry : top));
  if (me.total === 0) return { rank, isWinning: false, big: '$0', label: 'CART EMPTY', hint: 'LOAD UP TO WIN' };
  if (rank === 1) return { rank, isWinning: true, big: 'RICHEST', label: 'YOU WIN AT THE TILL', hint: `BY ${dollars(me.total - best.total)}, ${shortName(best.racer.name)} NEXT` };
  const missing = Math.floor((best.total - me.total) / me.multiplier) + 1;
  const winsByLeading = me.goodsValue * MULTIPLIER.firstAcross > best.total;
  if (missing > EASY_GRAB && winsByLeading) return { rank, isWinning: false, big: times(MULTIPLIER.firstAcross), label: 'CROSS THE LINE FIRST', hint: 'AND YOU WIN' };
  return { rank, isWinning: false, big: `+${dollars(missing)}`, label: 'GRAB THIS MUCH', hint: 'AND YOU WIN' };
}

export function createTillRank(card) {
  card.innerHTML = '<b data-part="big"></b><div><span class="print-label" data-part="label"></span><span class="till-hint" data-part="hint"></span></div>';
  const parts = findParts(card);
  let shown = null;
  let sinceChange = Infinity;

  function update(totals, dt) {
    sinceChange += dt;
    const next = standAtTill(totals);
    if (shown && sinceChange < HOLD_SEC) return;
    if (shown?.big === next.big && shown.hint === next.hint) return;
    if (shown && next.rank < shown.rank) pop(parts.big, 1.35, 320);
    shown = next;
    sinceChange = 0;
    print(parts.big, next.big);
    print(parts.label, next.label);
    print(parts.hint, next.hint);
    card.classList.toggle('is-winning', next.isWinning);
  }

  return { update, reset: () => { shown = null; } };
}
