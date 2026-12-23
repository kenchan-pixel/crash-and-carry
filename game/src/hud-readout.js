// What the race HUD shows this tick, read from the race state and never written back.

import { getBasketLoad } from './cart-load.js';
import { rankStandings } from './checkout-bill.js';
import { findIncoming } from './incoming-goods.js';
import { GAP_SPEED } from './live-totals.js';
import { PUSH_START, readPushPrompt } from './push-start.js';

const KMH_PER_MS = 3.6;

// The cart rocks at every tap, on the beat or not, and that tells how long ago the last one was.
function readTapAlong(state) {
  const prompt = readPushPrompt(state);
  const { rockTimer } = state.player.push;
  return prompt && { ...prompt, tapAgoSec: rockTimer > 0 ? PUSH_START.rockSec - rockTimer : Infinity, toGoSec: state.phase === 'grid' ? state.gridTimer : -state.raceElapsedSec };
}

export function readHud(state, circuit, houseRules) {
  const p = state.player;

  // Gap to leader (or ahead racer if leading)
  const leader = state.racers.find((r) => r.liveRank === 1) ?? p;
  const second = state.racers.find((r) => r.liveRank === 2) ?? p;
  let gapText = 'LEADER';
  if (p.liveRank === 1) {
    const leadSec = Math.max(0, (p.totalProgress - second.totalProgress) / GAP_SPEED);
    gapText = `-${leadSec.toFixed(1)}S AHEAD`;
  } else {
    const behindSec = Math.max(0, (leader.totalProgress - p.totalProgress) / GAP_SPEED);
    gapText = `+${behindSec.toFixed(1)}S`;
  }

  const isCounting = state.phase === 'grid' && Number.isFinite(state.gridTimer); // FIRST DAY holds the doors shut

  let displayRank = p.liveRank;
  if (state.phase === 'finished') {
    const sorted = rankStandings(state, houseRules, (r) => ({
      id: r.id,
      totalDue: r.finalTotalDue,
      finishTime: r.finishTime,
      goodsValue: r.finalGoodsValue,
    }));
    const idx = sorted.findIndex((r) => r.id === p.id);
    if (idx >= 0) displayRank = idx + 1;
  }


  return {
    lap: p.lap,
    totalLaps: state.totalLaps,
    rank: displayRank,
    racerCount: state.racers.length,
    trackId: circuit.id,
    trackName: circuit.name,
    gapText,
    raceSec: state.raceElapsedSec,
    firstFinishTime: state.firstFinishTime,
    finishLineAt: state.totalLaps * circuit.totalLength,
    multiplierDropping: state.firstFinishTime !== null && !p.finished,
    load: getBasketLoad(p.basket),
    loadCap: p.basket.capacity,
    kmh: Math.round(Math.max(0, p.speed) * KMH_PER_MS),
    isBoosting: p.drift.boostTimer > 0,
    fizz: p.fizz ?? 0,
    phase: state.phase,
    incoming: state.phase === 'racing' ? findIncoming(state) : null,
    countdownText: isCounting ? 'PUSH ON THE BEAT!' : '', // the number itself is on the big star, see countdown-burst.js
    pushPrompt: isCounting || state.phase === 'racing' ? readTapAlong(state) : null,
    shoppingList: {
      label: state.shoppingList.label,
      done: state.shoppingList.isDone(p),
    },
    ...houseRules?.hudFields?.(state),
  };
}
