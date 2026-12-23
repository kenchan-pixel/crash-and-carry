// The place that counts, right under the place on the road: where the player would stand if everybody paid now, and
// the shortest way to win from there. Fifth on the road with a full cart can be first at the till.

import { pop } from './card-motion.js';
import { shortName, dollars, findParts, ordinal, print } from './price-lettering.js';
import { MULTIPLIER } from './tuning.js';

const HOLD_SEC = 0.6; // totals jump about: a line stays long enough to be read
const EASY_GRAB = 90; // dollars of goods somebody can still pick up on the way

// totals: the rows of live-totals.js. Returns { rank, hint, isWinning }.
export function standAtTill(totals) {
  const me = totals.find(({ racer }) => racer.isPlayer);
  const rivals = totals.filter((entry) => entry !== me);
  const rank = 1 + rivals.filter(({ total }) => total > me.total).length;
  const best = rivals.reduce((top, entry) => (entry.total > top.total ? entry : top));
  if (me.total === 0) return { rank, isWinning: false, hint: 'EMPTY CART: GRAB SOME GOODS' };
  if (rank === 1) return { rank, isWinning: true, hint: `${dollars(me.total - best.total)} AHEAD OF ${shortName(best.racer.name)}` };
  const missing = Math.floor((best.total - me.total) / me.multiplier) + 1;
  const winsByLeading = me.goodsValue * MULTIPLIER.firstAcross > best.total;
  const hint = missing > EASY_GRAB && winsByLeading ? `TAKE THE LEAD: ×${MULTIPLIER.firstAcross} WINS IT` : `GRAB ${dollars(missing)} MORE TO WIN`;
  return { rank, isWinning: false, hint };
}

export function createTillRank(card) {
  card.innerHTML = '<b data-part="place"></b><div><span class="print-label">AT THE TILL NOW</span><span class="till-hint" data-part="hint"></span></div>';
  const parts = findParts(card);
  let shown = null;
  let sinceChange = Infinity;

  function update(totals, dt) {
    sinceChange += dt;
    const next = standAtTill(totals);
    if (shown && sinceChange < HOLD_SEC) return;
    if (shown?.rank === next.rank && shown.hint === next.hint) return;
    if (shown && next.rank < shown.rank) pop(parts.place, 1.35, 320);
    shown = next;
    sinceChange = 0;
    print(parts.place, ordinal(next.rank));
    print(parts.hint, next.hint);
    card.classList.toggle('is-winning', next.isWinning);
  }

  return { update, reset: () => { shown = null; } };
}
