// What wins this race from here, right under the place on the road: the money the player is short of the richest
// cart, or how far ahead of it they are. Fifth on the road with a full cart can still win at the till.
// The card promises a win only where the rules of the till give one and the goods still fit in the cart.

import { getBasketLoad } from './cart-load.js';
import { pop } from './card-motion.js';
import { GOODS_CATALOG } from './goods-catalog.js';
import { shortName, dollars, findParts, print, times } from './price-lettering.js';
import { computeTotalDue } from './time-multiplier.js';
import { MULTIPLIER } from './tuning.js';

const HOLD_SEC = 0.6; // totals jump about: a line stays long enough to be read
const EASY_GRAB = 90; // dollars of goods somebody can still pick up on the way

const mostByRoom = [0];
// The dearest goods that fit in so much free load, at full price and with none of them golden
export function mostGoodsFor(room) {
  for (let load = mostByRoom.length; load <= room; load++) {
    const fitting = Object.values(GOODS_CATALOG).filter(({ weight }) => weight <= load);
    mostByRoom[load] = Math.max(mostByRoom[load - 1], ...fitting.map(({ weight, price }) => price + mostByRoom[load - weight]));
  }
  return mostByRoom[Math.max(0, room)];
}

const roomIn = ({ finished, basket }) => (finished ? 0 : basket.capacity - getBasketLoad(basket));

// Level totals go to whoever is through the checkout first, as in sortFinalStandings()
const beats = (a, b) => (a.total !== b.total ? a.total > b.total : a.racer.liveRank < b.racer.liveRank);

// The least extra goods that end above `total`; rounding at the till can make the first guess a dollar short
function goodsMissing({ goodsValue, multiplier }, total) {
  let missing = Math.max(1, Math.floor(total / multiplier) - goodsValue);
  while (computeTotalDue(goodsValue + missing, multiplier) <= total) missing += 1;
  return missing;
}

// There is one x5. Whoever takes it leaves everybody else at x3 or less.
function winsByLeading(me, rivals) {
  if (me.racer.liveRank === 1 || [me, ...rivals].some(({ racer }) => racer.finished)) return false;
  const richest = Math.max(...rivals.map(({ goodsValue }) => goodsValue));
  return computeTotalDue(me.goodsValue, MULTIPLIER.firstAcross) > computeTotalDue(richest, MULTIPLIER.trailingStart);
}

// totals: the rows of live-totals.js. Returns the place at the till and the three lettered parts of the card.
export function standAtTill(totals) {
  const me = totals.find(({ racer }) => racer.isPlayer);
  const rivals = totals.filter((entry) => entry !== me);
  const rank = 1 + rivals.filter((entry) => beats(entry, me)).length;
  const best = rivals.reduce((top, entry) => (beats(entry, top) ? entry : top));
  const rival = shortName(best.racer.name);
  const card = (big, label, hint) => ({ rank, isWinning: rank === 1 && me.total > 0, big, label, hint });

  if (me.total === 0) return card('$0', 'CART EMPTY', 'LOAD UP TO WIN');
  if (rank === 1) return card('RICHEST', 'YOU WIN AT THE TILL', me.total === best.total ? `LEVEL WITH ${rival}` : `BY ${dollars(me.total - best.total)}, ${rival} NEXT`);
  const missing = goodsMissing(me, best.total);
  const isInReach = missing <= mostGoodsFor(roomIn(me.racer));
  const grab = () => card(`+${dollars(missing)}`, 'GRAB THIS MUCH', 'AND YOU WIN');
  if (isInReach && missing <= EASY_GRAB) return grab();
  if (winsByLeading(me, rivals)) return card(times(MULTIPLIER.firstAcross), 'CROSS THE LINE FIRST', 'AND YOU WIN');
  if (isInReach) return grab();
  return card(dollars(best.total - me.total), `BEHIND ${rival}`, best.racer.finished ? 'SWAP UP: DEARER GOODS' : 'HIT THEM: GOODS FALL OUT');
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
    if (shown?.big === next.big && shown.label === next.label && shown.hint === next.hint) return;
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
