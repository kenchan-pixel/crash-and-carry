// How shelves of goods stand on the road: a row of four across the aisle, dearest against the shelf and cheapest on
// the far side. A cart takes one or two of a row as it passes, so everybody picks a line and something is left behind.

import { GOODS_CATALOG } from '../tuning.js';

const ROW = 4;
const CHEAP_GOODS = ['tp', 'oil', 'soda']; // what a short row is filled up with
const GAP = 2.7; // wider than a cart's reach to one side, so one pass never clears a row
const SHELF_ROOM = 2.4;
const SLANT = 0.7; // metres along the lap from one good to the next

function fillUp(goods) {
  const extra = CHEAP_GOODS.filter((goodId) => !goods.some((good) => good.goodId === goodId));
  return [...goods, ...extra.slice(0, Math.max(0, ROW - goods.length)).map((goodId) => ({ goodId, golden: false }))];
}

// `side` is where the row starts, in metres right of the middle. Returns [{ goodId, golden, s, lateral, x, z }].
export function standInRow(spline, startS, side, goods) {
  const shelf = Math.sign(side) || 1;
  const widest = spline.sampleAtS(startS).halfWidth - SHELF_ROOM;
  const outermost = Math.min(widest, Math.abs(side) + 1.2);
  const dearestFirst = fillUp(goods).sort((a, b) => Number(b.golden) - Number(a.golden) || GOODS_CATALOG[b.goodId].price - GOODS_CATALOG[a.goodId].price);
  return dearestFirst.map(({ goodId, golden }, i) => {
    const s = spline.wrapS(startS + i * SLANT);
    const lateral = shelf * (outermost - i * GAP);
    const { x, z } = spline.pointAt(s, lateral);
    return { goodId, golden, s, lateral, x, z };
  });
}
