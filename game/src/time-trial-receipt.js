// The printed lines of a TIME TRIAL receipt: lap by lap, then the time and what it did to the record.

import { stopwatch } from './price-lettering.js';
import { barcodeFooter, headLine } from './receipt-lines.js';

function row(label, value, kind = '') {
  return `<div class="receipt-row ${kind}"><span>${label}</span><span>${value}</span></div>`;
}

function verdict({ time, before, isNewTime, isKept }) {
  if (!before) return row('FIRST TIME ON THE BOARD', isKept ? 'SAVED' : 'THIS VISIT ONLY', 'is-list-done');
  const gap = Math.abs(time - before.time).toFixed(2);
  const isHair = gap === '0.00';
  if (isNewTime) return row('NEW BEST TIME', isHair ? 'BY A HAIR' : `-${gap}S`, 'is-list-done');
  return isHair ? row('LEVEL WITH YOUR BEST', '') : row('SLOWER THAN YOUR BEST', `+${gap}S`);
}

function nextTry({ isNewTime, hasGhost }) {
  if (!hasGhost) return 'NEXT TRY: BEAT THIS TIME';
  return isNewTime ? 'NEXT TRY: RACE THE GHOST OF THIS RUN' : 'YOUR GHOST IS WAITING';
}

// Same shape as the lines in checkout-receipt.js: html, how long the till waits, the price it beeps for.
export function timeTrialPrintout(data) {
  const { trial } = data;
  const { time, lapTimes, lap, before, isNewTime, isNewLap } = trial;
  return [
    { html: headLine(data), wait: 0 },
    ...lapTimes.map((lapTime, i) => ({ html: row(`LAP ${i + 1}`, stopwatch(lapTime), lapTime === lap ? 'is-golden' : ''), wait: 0.3, beep: 30 })),
    { html: `<div class="receipt-total is-time"><span>THREE<br>LAPS</span><b>${stopwatch(time)}</b></div>`, wait: 0.5, beep: 90, stampsRank: isNewTime },
    { html: verdict(trial), wait: 0.5 },
    { html: row('BEST TIME', stopwatch(isNewTime ? time : before.time), 'is-subtotal'), wait: 0.15 },
    { html: row('BEST LAP', `${isNewLap && before ? 'NEW ' : ''}${stopwatch(isNewLap ? lap : before.lap)}`), wait: 0.1 },
    { html: row(nextTry(trial), ''), wait: 0.15 },
    { html: barcodeFooter(data), wait: 0.05 },
  ];
}
