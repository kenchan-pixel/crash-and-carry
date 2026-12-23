// Where the fast line is worth painting: every real bend with its braking point, the apex where the line comes
// closest to the inside kerb, and its exit. Pure arithmetic, so it can be checked without a picture.

import { racingLineOf } from '../racing-line.js';

const LOOK_EVERY = 2;
const BENDING = 1 / 80; // 1 / metres of radius: from here on a stretch belongs to a bend
const SAME_BEND_GAP = 10; // metres of straighter line inside one long bend
const REAL_BEND = { sharpest: 1 / 50, turn: 0.55 }; // radians; anything less is driven without a thought
const BRAKE_BEFORE = 16;
const RUN_OUT = 18;
const AT_THE_KERB = 0.3; // metres off its closest that still count as touching the inside

function stretchesOf(line, totalLength) {
  const count = Math.floor(totalLength / LOOK_EVERY);
  const signAt = (i) => {
    const bend = line.bendAt(i * LOOK_EVERY);
    return Math.abs(bend) < BENDING ? 0 : Math.sign(bend);
  };
  // Begin on a straight, so that no bend is cut in two where the lap closes.
  let first = 0;
  while (first < count && signAt(first) !== 0) first++;
  const stretches = [];
  for (let i = first; i < first + count; i++) {
    const sign = signAt(i);
    if (sign === 0) continue;
    const s = i * LOOK_EVERY;
    const last = stretches.at(-1);
    if (last && last.sign === sign && s - last.to <= SAME_BEND_GAP) last.to = s;
    else stretches.push({ sign, from: s, to: s });
  }
  return stretches;
}

// The middle of the longest run along the inside kerb.
function findApex(line, { sign, from, to }) {
  const nearness = (s) => line.sideAt(s) * sign;
  let closest = -Infinity;
  for (let s = from; s <= to; s += LOOK_EVERY) closest = Math.max(closest, nearness(s));
  let best = { from, to: from };
  let run = null;
  for (let s = from; s <= to; s += LOOK_EVERY) {
    if (nearness(s) < closest - AT_THE_KERB) {
      run = null;
      continue;
    }
    run = { from: run?.from ?? s, to: s };
    if (run.to - run.from >= best.to - best.from) best = run;
  }
  return (best.from + best.to) / 2;
}

// Bends in the order of the lap: { startS, apexS, endS, side }. `side` is +1 where the inside is on the right.
// Distances run on past the lap length instead of jumping back, so startS < apexS < endS always holds.
export function linesThroughBends({ spline }) {
  const line = racingLineOf(spline);
  const bends = stretchesOf(line, spline.totalLength).filter(({ from, to }) => {
    let sharpest = 0;
    for (let s = from; s <= to; s += LOOK_EVERY) sharpest = Math.max(sharpest, Math.abs(line.bendAt(s)));
    return sharpest >= REAL_BEND.sharpest && Math.abs(line.turnBetween(from, 0, to - from)) >= REAL_BEND.turn;
  });
  return bends.map((bend, i) => {
    // Between two bends in a row the exit of one hands over to the braking point of the next.
    const before = bends[i - 1] ?? { to: bends.at(-1).to - spline.totalLength };
    const after = bends[i + 1] ?? { from: bends[0].from + spline.totalLength };
    return {
      startS: Math.max(bend.from - BRAKE_BEFORE, (before.to + bend.from) / 2),
      apexS: findApex(line, bend),
      endS: Math.min(bend.to + RUN_OUT, (bend.to + after.from) / 2),
      side: bend.sign,
    };
  });
}
