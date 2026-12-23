// The printed lines of a checkout receipt, top to bottom, as HTML strings.

import { clockTime, dollars, ordinal, times } from './price-lettering.js';
import { gradeStamp } from './track-records.js';
import { tripInWords } from './trip-tally.js';

function row(label, value, kind = '') {
  return `<div class="receipt-row ${kind}"><span>${label}</span><span>${value}</span></div>`;
}

const MODE_HEADS = { 'last-basket': 'LAST BASKET · ', 'time-trial': 'TIME TRIAL · ', 'first-day': 'FIRST DAY · ', spree: '90 SECOND SPREE · ' };

export function headLine({ circuitName, racerName, mode }) {
  return `<div class="receipt-head"><b>CRASH &amp; CARRY</b><span>${MODE_HEADS[mode] ?? ''}${circuitName} · SHOPPER ${racerName}</span></div>`;
}

// Same goods share a line: "3 MELON  $135". Whatever does not fit is summed up on the last line.
export function goodsLines(items, mostLines) {
  const groups = new Map();
  for (const { label, golden, price } of items) {
    const group = groups.get(label) ?? { label, golden, count: 0, price: 0 };
    group.count += 1;
    group.price += price;
    groups.set(label, group);
  }
  const sorted = [...groups.values()].sort((a, b) => b.price - a.price);
  const shown = sorted.length > mostLines ? sorted.slice(0, mostLines - 1) : sorted;
  const rest = sorted.slice(shown.length);
  const lines = shown.map(({ label, golden, count, price }) => ({
    html: row(`${count} ${label}`, dollars(price), golden ? 'is-golden' : ''),
    price,
  }));
  if (rest.length > 0) {
    const count = rest.reduce((sum, group) => sum + group.count, 0);
    const price = rest.reduce((sum, group) => sum + group.price, 0);
    lines.push({ html: row(`${count} OTHER GOODS`, dollars(price)), price });
  }
  return lines.length > 0 ? lines : [{ html: row('EMPTY CART', '$0'), price: 0 }];
}

const tripsText = (count) => `${count} ${count === 1 ? 'TRIP' : 'TRIPS'}`;

export function subtotalLine({ goodsValue, neededToStay, spree }) {
  if (spree) return row(`RUNG UP IN ${tripsText(spree.trips)}`, dollars(spree.rungUp), 'is-subtotal');
  return row(neededToStay ? `GOODS · ${dollars(neededToStay)} NEEDED TO STAY` : 'GOODS', dollars(goodsValue), 'is-subtotal');
}

// "0.08S" when the player crossed first and somebody else made it before the gate closed, otherwise null.
// In a SPREE nobody crosses first: there it is the money.
export function winningMargin({ finishOrder, standings, timedOut, outAfterLap, spree }) {
  if (spree) return finishOrder === 1 ? dollars(standings[0].totalDue - standings[1].totalDue) : null;
  const [winner, chaser] = [1, 2].map((order) => standings?.find((shopper) => shopper.finishOrder === order));
  return finishOrder === 1 && !timedOut && !outAfterLap && chaser && !chaser.timedOut ? `${(chaser.finishTime - winner.finishTime).toFixed(2)}S` : null;
}

export function multiplierLine({ finishOrder, multiplier, standings, timedOut, outAfterLap, spree, totalDue }) {
  if (spree) return row(spree.leftInCart > 0 ? `${dollars(spree.leftInCart)} STILL IN THE CART: HALF` : 'NOTHING LEFT IN THE CART', `+${dollars(totalDue - spree.rungUp)}`, 'is-multiplier');
  if (outAfterLap) return row(`LAP ${outAfterLap}: LOWEST 2 BASKETS LEAVE`, 'OUT', 'is-multiplier');
  if (timedOut) return row('CHECKOUT CLOSED', times(multiplier), 'is-multiplier');
  const winner = standings.find((shopper) => shopper.finishOrder === 1);
  const player = standings.find((shopper) => shopper.isPlayer);
  const margin = winningMargin({ finishOrder, standings });
  const label = finishOrder === 1
    ? `FIRST ACROSS${margin ? ` BY ${margin}` : ''}`
    : `${(player.finishTime - winner.finishTime).toFixed(2)}S AFTER FIRST`;
  return row(label, times(multiplier), 'is-multiplier');
}

export function totalDueBar({ totalDue, trackRecord }) {
  return `<div class="receipt-total"><span>TOTAL<br>DUE</span>${trackRecord ? gradeStamp(totalDue) : ''}<b>${totalDue}</b></div>`;
}

// How this total stands on this track, and what the next grade asks for
export function trackRecordLine({ trackRecord }) {
  if (!trackRecord) return '';
  const { best, isNew, next } = trackRecord;
  return row(isNew ? 'NEW TRACK RECORD!' : `TRACK RECORD ${best}`, next ? `${next.letter} FROM ${next.from}` : 'TOP GRADE', isNew ? 'is-track-record' : '');
}

export function shoppingListLine({ shoppingListLabel, shoppingListDone }) {
  return row(`LIST: ${shoppingListLabel}`, shoppingListDone ? '+1 STAMP' : 'MISSED', shoppingListDone ? 'is-list-done' : '');
}

export function tripLine({ trip }) {
  const words = trip && tripInWords(trip);
  return words ? row('THIS TRIP', words) : null;
}

// Sent home in LAST BASKET: their goods never reached the till.
function tillCells({ outAfterLap, multiplier, totalDue, tillTrips }) {
  if (tillTrips !== undefined) return `<td>${tripsText(tillTrips)}</td><td>${totalDue}</td>`;
  return outAfterLap ? `<td>LAP ${outAfterLap}</td><td>OUT</td>` : `<td>${times(multiplier)}</td><td>${totalDue}</td>`;
}

// What this race opened up in the DRESS UP side of MY CART
export function newAtMyCartLine({ newAtMyCart = [] }) {
  const [first, ...others] = newAtMyCart;
  if (!first) return '';
  const words = others.length > 1 ? `${first} + ${others.length} MORE` : [first, ...others].join(' + ');
  return `<div class="receipt-row is-new-look"><span>NEW AT MY CART: ${words}</span></div>`;
}

export function standingsTable(standings, howMany) {
  const rows = standings.slice(0, howMany).map((shopper) => `
    <tr class="${shopper.isPlayer ? 'is-player' : ''}"><td>${ordinal(shopper.rank)}</td><td>${shopper.name}</td>
    <td>${dollars(shopper.goodsValue)}</td>${tillCells(shopper)}</tr>`);
  return `<table class="receipt-standings">${rows.join('')}</table>`;
}

export function cupTable({ raceNumber, totalRaces, finished, playerCupRank, topStandings }) {
  const places = topStandings.map((shopper, i) => `<span class="${shopper.isPlayer ? 'is-player' : ''}">${i + 1} ${shopper.name} <b>${shopper.cupPoints}</b></span>`);
  const heading = finished ? `CUP FINISHED: YOU ARE ${ordinal(playerCupRank)}` : `CUP AFTER RACE ${raceNumber} OF ${totalRaces}`;
  return `<div class="receipt-cup"><b>${heading}</b><div>${places.join('')}</div></div>`;
}

export function timesLine({ standings, bestLap }) {
  const { finishTime } = standings.find((shopper) => shopper.isPlayer);
  return row(`RACE ${clockTime(finishTime)}`, bestLap ? `BEST LAP ${clockTime(bestLap)}` : '');
}

export function barcodeFooter({ totalDue, rank }) {
  let x = 0;
  const bars = [];
  for (let i = 0; i < 46; i += 1) {
    const width = 1 + ((totalDue + i * i * 7 + rank * i) % 3);
    if (i % 2 === 0) bars.push(`M${x} 0h${width}v10h-${width}z`);
    x += width;
  }
  return `<div class="receipt-footer"><span>THANK YOU FOR CRASHING</span><svg viewBox="0 0 ${x} 10" preserveAspectRatio="none" aria-hidden="true"><path d="${bars.join('')}"/></svg></div>`;
}
