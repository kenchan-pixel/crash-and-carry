// What the race HUD shows this tick, read from the race state and never written back.

import { getBasketLoad } from './cart-load.js';
import { rankStandings } from './checkout-bill.js';
import { GAP_SPEED } from './live-totals.js';
import { SIM } from './tuning.js';

const KMH_PER_MS = 3.6;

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

  let countdownText = '';
  if (state.phase === 'grid' && Number.isFinite(state.gridTimer)) {
    const stepNum = Math.ceil(Math.max(0, state.gridTimer) / SIM.countdownBeepInterval);
    countdownText = stepNum > 0 ? `DOORS OPEN IN ${stepNum}` : 'DOORS OPEN!';
  }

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

  let pushPrompt = null;
  if (state.phase === 'racing' && (p.push.mode === 'pushing' || p.push.mode === 'vaulting')) {
    const { stepIndex, totalSteps, stepInterval, beatTimer, stepConsumed } = p.push;
    pushPrompt = {
      beats: totalSteps - 1,
      done: Array.from({ length: totalSteps }, (_, i) => (i < stepIndex || (i === stepIndex && stepConsumed) ? 'good' : null)),
      current: stepIndex,
      toNextBeatSec: beatTimer,
      beatGapSec: stepInterval,
      isHopStep: stepIndex === totalSteps - 1,
      verdict: p.push.lastFeedbackTimer > 0 ? p.push.lastFeedback : '',
    };
  }

  return {
    lap: p.lap,
    totalLaps: state.totalLaps,
    rank: displayRank,
    racerCount: state.racers.length,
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
    countdownText,
    pushPrompt,
    shoppingList: {
      label: state.shoppingList.label,
      done: state.shoppingList.isDone(p),
    },
    ...houseRules?.hudFields?.(state),
  };
}
