// How to play: the three rules of the sale and the controls.

import { goodsPicture } from './goods-pictures.js';
import { priceBurst } from './price-burst.js';
import { EXPRESS_LANE } from './tuning.js';

const KEYBOARD = [
  ['W / UP', 'GO'], ['A D / LEFT RIGHT', 'STEER'],
  ['S / DOWN', 'BRAKE'], ['HOLD SPACE + STEER', 'DRIFT, LET GO TO BOOST'],
  ['E / CLICK', 'THROW TOP GOOD'], ['W W W SPACE', 'PUSH-START ON THE BEAT'],
  ['ESC', 'PAUSE'], ['R', 'RESTART'],
];

export const howToPlayCard = {
  title: 'HOW TO PLAY',

  html() {
    const keys = KEYBOARD.map(([key, action]) => `<div><kbd>${key}</kbd><span>${action}</span></div>`);
    return `
      <div class="rule-row">
        <div class="rule"><div class="rule-picture">${goodsPicture('tv')}</div><b>1. GRAB GOODS</b><p>DRIVE INTO THEM. A FULL CART IS WORTH MORE BUT TURNS SLOWER.</p></div>
        <div class="rule"><div class="rule-picture">${goodsPicture('watermelon')}</div><b>2. THROW THEM</b><p>EVERY GOOD IS A WEAPON. THROW IT AND ITS PRICE IS GONE.</p></div>
        <div class="rule"><div class="rule-picture rule-burst">${priceBurst()}<b>×5</b></div><b>3. CHECK OUT</b><p>GOODS × 5 IF YOU CROSS FIRST. ×3 AND FALLING FOR THE REST.</p></div>
      </div>
      <p class="rule-note">THE HIGHEST TOTAL DUE WINS. CARTS WITH LOAD ${EXPRESS_LANE.maxLoad} OR LESS MAY USE THE EXPRESS LANE.</p>
      <div class="key-list">${keys.join('')}</div>`;
  },
};
