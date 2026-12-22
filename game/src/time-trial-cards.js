// TIME TRIAL on screen: the big stopwatch at the bottom with the gap to the ghost, and the times to beat
// under the lap card.

import { findParts, print, stopwatch } from './price-lettering.js';
import { TIME_TRIAL } from './time-trial.js';

function ghostWords(gapSec, hasBest) {
  if (gapSec === null) return hasBest ? 'BEAT YOUR BEST' : 'SET THE FIRST TIME';
  const gap = Math.abs(gapSec).toFixed(1);
  if (gap === '0.0') return 'LEVEL WITH GHOST';
  return gapSec < 0 ? `${gap}S AHEAD OF GHOST` : `${gap}S BEHIND GHOST`;
}

export function createTimeTrialCards({ clockCorner, timesCard }) {
  clockCorner.innerHTML = `
    <div class="trial-clock paper-card torn-top">
      <span class="trial-ghost" data-part="ghost"></span>
      <b class="trial-time" data-part="time"></b>
    </div>`;
  timesCard.innerHTML = `
    <div class="basket-count-head">TIME TRIAL</div>
    ${Array.from({ length: TIME_TRIAL.laps }, (_, i) => `<div class="trial-row" data-part="lap${i}"><span>LAP ${i + 1}</span><b data-part="lapTime${i}"></b></div>`).join('')}
    <div class="trial-row is-best"><span>BEST LAP</span><b data-part="bestLap"></b></div>
    <div class="trial-row is-best"><span>BEST TIME</span><b data-part="bestTime"></b></div>`;
  const clock = findParts(clockCorner);
  const card = findParts(timesCard);

  function update({ best, raceSec, lapTimes, gapSec }) {
    print(clock.time, stopwatch(raceSec, 1));
    print(clock.ghost, ghostWords(gapSec, Boolean(best)));
    clock.ghost.classList.toggle('is-ahead', gapSec !== null && gapSec < -0.05);
    clock.ghost.classList.toggle('is-behind', gapSec !== null && gapSec > 0.05);
    const lapBefore = lapTimes.reduce((sum, lap) => sum + lap, 0);
    for (let i = 0; i < TIME_TRIAL.laps; i++) {
      const isRunning = i === lapTimes.length;
      print(card[`lapTime${i}`], i < lapTimes.length ? stopwatch(lapTimes[i]) : isRunning ? stopwatch(raceSec - lapBefore, 1) : '-');
      card[`lap${i}`].classList.toggle('is-running', isRunning);
    }
    print(card.bestLap, best ? stopwatch(best.lap) : '-');
    print(card.bestTime, best ? stopwatch(best.time) : '-');
  }

  return { update };
}
