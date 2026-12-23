// Running order under the place card: the top four plus the player, each with the total they would pay now.
// The gold star is on the highest total, which is not always the cart in front.

import { createSlidingRows } from './sliding-rows.js';
import { SIM } from './tuning.js';

const ROWS = 5;
const SWAP_SEC = 0.35; // one swap is slid to its end before the next begins, however hard two carts fight

export function pickRows(totals) {
  const order = [...totals].sort((a, b) => a.racer.liveRank - b.racer.liveRank);
  const shown = order.slice(0, ROWS);
  const player = order.find(({ racer }) => racer.isPlayer);
  if (!shown.includes(player)) shown[ROWS - 1] = player;
  return shown;
}

export function richestOf(totals) {
  const richest = totals.reduce((best, entry) => (entry.total > best.total ? entry : best));
  return richest.total > 0 ? richest.racer : null;
}

export function createStandingsStrip(card) {
  const rows = createSlidingRows(card, SIM.racerCount);
  card.style.setProperty('--rows', ROWS);
  let order = []; // { racer, place } as printed
  let sinceSwap = Infinity;

  function update(totals, dt) {
    sinceSwap += dt;
    const next = pickRows(totals).map(({ racer }) => ({ racer, place: racer.liveRank }));
    const isSame = next.length === order.length && next.every(({ racer, place }, i) => racer === order[i].racer && place === order[i].place);
    if (!isSame && sinceSwap >= SWAP_SEC) {
      order = next;
      sinceSwap = 0;
    }
    const richest = richestOf(totals);
    const totalOf = new Map(totals.map((entry) => [entry.racer, entry.total]));
    rows.show(order.map(({ racer, place }) => ({ racer, place, value: totalOf.get(racer) ?? 0, hasStar: racer === richest })), dt);
  }

  function reset() {
    order = [];
    sinceSwap = Infinity;
    rows.reset();
  }

  return { update, reset };
}
