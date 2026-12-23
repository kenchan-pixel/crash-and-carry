// The FIRST DAY diploma: every order with its mark, the first total of a new shopper, and the manager's seal.
// Same shape as the lines in checkout-receipt.js: html, how long the till waits, the price it beeps for.

import { times } from './price-lettering.js';
import { headLine, subtotalLine, totalDueBar } from './receipt-lines.js';
import { stacklebyPortrait } from './stackleby-portrait.js';
import { ORDERS } from './training-orders.js';

function orderLine({ title }, mark) {
  return `<div class="receipt-row diploma-order"><span>${title}</span><b class="is-${mark}">${mark === 'done' ? '✓ DONE' : 'NEXT TIME'}</b></div>`;
}

function seal(racerName) {
  return `<div class="diploma-seal">${stacklebyPortrait()}<p>THIS IS TO CERTIFY THAT<b>${racerName}</b>MAY PUSH A CART IN MY STORE.<i>Mr Stackleby, Manager</i></p></div>`;
}

export function diplomaPrintout(data) {
  const { diploma, racerName, multiplier } = data;
  return [
    { html: headLine(data), wait: 0 },
    { html: '<div class="diploma-title">DIPLOMA</div>', wait: 0.3, beep: 45 },
    ...ORDERS.map((order, i) => ({ html: orderLine(order, diploma[i] ?? 'missed'), wait: 0.12, beep: 20 })),
    { html: subtotalLine(data), wait: 0.3 },
    { html: `<div class="receipt-row is-multiplier"><span>${multiplier === 5 ? 'FIRST ACROSS' : 'AT THE TILL'}</span><span>${times(multiplier)}</span></div>`, wait: 0.3, beep: 45 },
    { html: totalDueBar(data), wait: 0.4, beep: 90, stampsRank: true },
    { html: seal(racerName), wait: 0.4 },
  ];
}
