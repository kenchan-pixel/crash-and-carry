// Checkout receipt: a long till roll that prints line by line down the right side after the race.

import { diplomaPrintout } from './diploma-receipt.js';
import { createLoyaltyStamps } from './loyalty-stamps.js';
import { priceBurst } from './price-burst.js';
import { findParts, ordinal, ordinalSuffix, print } from './price-lettering.js';
import {
  barcodeFooter, cupTable, goodsLines, headLine, multiplierLine,
  newAtMyCartLine, shoppingListLine, standingsTable, subtotalLine, timesLine, totalDueBar, trackRecordLine, tripLine, winningMargin,
} from './receipt-lines.js';
import { timeTrialPrintout } from './time-trial-receipt.js';
import { isTouchDevice } from './touch-controls.js';

const LONGEST_GOODS_PRINT_SEC = 2.4;
const CLIMB_FROM = 4; // worst place at a lap line that makes a win a comeback

function elementFrom(html) {
  const holder = document.createElement('template');
  holder.innerHTML = html;
  return holder.content.firstElementChild;
}

// Each entry: what to print, how long the till waits before it, and the price it beeps for.
function planPrintout(data, stamping) {
  const stampCard = (wait) => {
    const { card, thump, show } = createLoyaltyStamps(data, stamping);
    return { element: card, wait, onPrinted: thump, showStamps: show };
  };
  if (data.diploma) {
    const lines = diplomaPrintout(data).map(({ html, ...rest }) => ({ element: elementFrom(html), ...rest }));
    if (data.stampsEarned > 0) lines.push(stampCard(0.3));
    return lines;
  }
  if (data.trial) return timeTrialPrintout(data).map(({ html, ...rest }) => ({ element: elementFrom(html), ...rest }));
  const isCup = Boolean(data.cupSummary); // the Cup table needs room: shorter lists above it
  const goods = goodsLines(data.items, isCup ? 3 : 5);
  const goodsWait = Math.min(0.3, LONGEST_GOODS_PRINT_SEC / goods.length);
  const trip = tripLine(data);
  const newLook = newAtMyCartLine(data);
  const record = trackRecordLine(data);
  const places = isCup ? 3 : 5 - (newLook ? 1 : 0); // so that the race time still fits on the roll
  const line = (html, wait, beep = 0) => ({ element: elementFrom(html), wait, beep });
  return [
    line(headLine(data), 0),
    ...goods.map(({ html, price }) => line(html, goodsWait, price)),
    line(subtotalLine(data), 0.3),
    line(multiplierLine(data), 0.45, 45),
    { ...line(totalDueBar(data), 0.5, 90), stampsRank: true },
    ...(record ? [line(record, 0.2)] : []),
    ...(trip ? [line(trip, 0.3)] : []),
    line(shoppingListLine(data), 0.5),
    line(standingsTable(data.standings, places), 0.15),
    ...(isCup ? [line(cupTable(data.cupSummary), 0.15)] : []),
    stampCard(0.15),
    ...(newLook ? [line(newLook, 0.3)] : []),
    line(timesLine(data), 0.1),
    line(barcodeFooter(data), 0.05),
  ];
}

export function createCheckoutReceipt(container, { onContinue, onMainMenu, onBeep, onThump, onMyCart }) {
  container.innerHTML = `
    <aside class="receipt" role="dialog" aria-label="CHECKOUT RECEIPT" data-part="receipt">
      <div class="receipt-roll" data-part="roll"></div>
      <div class="receipt-actions" data-part="actions">
        <button type="button" class="print-btn print-btn--primary" data-part="next"></button>
        <button type="button" class="print-btn print-btn--mustard" data-part="myCart">MY CART</button>
        <button type="button" class="print-btn print-btn--teal" data-part="menu">MAIN MENU</button>
      </div>
      <div class="receipt-hurry" data-part="hurry">${isTouchDevice ? 'TAP' : 'SPACE'}: PRINT FASTER</div>
      <div class="receipt-rank" data-part="rank">${priceBurst({ points: 20, depth: 0.14 })}<b><span data-part="place"></span><small data-part="suffix"></small></b><div class="receipt-margin" data-part="margin"></div><div class="receipt-climb" data-part="climb"></div></div>
    </aside>`;
  const parts = findParts(container);
  let visible = false;
  let waiting = [];
  let sinceLastLine = 0;
  let showStamps = null;

  parts.next.addEventListener('click', () => onContinue());
  parts.myCart.addEventListener('click', () => onMyCart());
  parts.menu.addEventListener('click', () => onMainMenu());
  parts.roll.addEventListener('click', printEverything);

  function printNextLine() {
    const { element, stampsRank, onPrinted } = waiting.shift();
    parts.roll.append(element);
    onPrinted?.();
    parts.roll.scrollTop = parts.roll.scrollHeight;
    if (stampsRank) parts.rank.hidden = false;
    if (waiting.length === 0) finishPrinting();
  }

  function finishPrinting() {
    parts.receipt.classList.add('is-complete');
    parts.actions.hidden = false;
    parts.hurry.hidden = true;
    parts.roll.scrollTop = 0;
    parts.next.focus();
  }

  function printEverything() {
    while (waiting.length > 0) printNextLine();
  }

  function onKeyDown(event) {
    if (event.code === 'Escape' && !event.repeat) {
      event.preventDefault();
      onMainMenu();
    } else if (waiting.length > 0 && !event.repeat && ['Space', 'Enter'].includes(event.code)) {
      event.preventDefault();
      printEverything();
    }
  }

  function nextButtonLabel({ cupSummary: cup, diploma }) {
    if (diploma) return 'YOUR FIRST REAL RACE';
    if (!cup) return 'RACE AGAIN';
    return cup.finished ? 'NEW CUP' : 'NEXT CUP RACE';
  }

  // What the star on the edge of the roll says
  function sticker({ trial, diploma, rank }) {
    if (trial) return ['NEW', 'BEST'];
    return diploma ? ['A', '+'] : [rank, ordinalSuffix(rank)];
  }

  function show(data) {
    waiting = planPrintout(data, { onMyCart, onThump });
    showStamps = waiting.find((line) => line.showStamps)?.showStamps;
    sinceLastLine = 0;
    parts.roll.replaceChildren();
    parts.receipt.classList.remove('is-complete');
    parts.actions.hidden = true;
    parts.hurry.hidden = false;
    parts.rank.hidden = true;
    parts.rank.classList.toggle('is-first', data.rank === 1);
    parts.receipt.classList.toggle('is-gold', Boolean(data.goldPaper));
    parts.rank.classList.toggle('is-record', Boolean(data.trial));
    const [place, suffix] = sticker(data);
    print(parts.place, place);
    print(parts.suffix, suffix);
    // The first across can still pay less than others: a margin belongs only beside a first place.
    const margin = data.rank === 1 && !data.trial && !data.diploma ? winningMargin(data) : null;
    parts.margin.hidden = !margin;
    print(parts.margin, `BY ${margin}`);
    const from = data.trip?.lowestPlace ?? 1;
    parts.climb.hidden = data.rank !== 1 || from < CLIMB_FROM || Boolean(data.trial || data.diploma || data.spree);
    print(parts.climb, `${ordinal(from)} TO 1ST`);
    print(parts.next, nextButtonLabel(data));
    parts.menu.hidden = parts.myCart.hidden = Boolean(data.diploma);
    container.hidden = false;
    if (!visible) window.addEventListener('keydown', onKeyDown);
    visible = true;
    if (data.instant) printEverything();
  }

  // Stamps were spent in MY CART meanwhile
  function reprintStamps(progress) {
    showStamps?.(progress);
    parts.next.focus();
  }

  function hide() {
    window.removeEventListener('keydown', onKeyDown);
    visible = false;
    waiting = [];
    container.hidden = true;
  }

  function update(dt) {
    sinceLastLine += dt;
    while (waiting.length > 0 && sinceLastLine >= waiting[0].wait) {
      sinceLastLine -= waiting[0].wait;
      if (waiting[0].beep) onBeep(waiting[0].beep);
      printNextLine();
    }
  }

  return { show, showStamps: reprintStamps, hide, update, isVisible: () => visible };
}
