// How to play: the three rules of the sale and the controls.

import { goodsPicture } from './goods-pictures.js';
import { keyName } from './key-bindings.js';
import { priceBurst } from './price-burst.js';
import { isTouchDevice } from './touch-controls.js';
import { EXPRESS_LANE } from './tuning.js';

function listKeys(bindings) {
  const key = (control) => keyName(bindings[control][0]);
  const [go, drift] = [key('drive'), key('drift')];
  return [
    [go, 'DRIVE'], [`${key('left')} ${key('right')}`, 'STEER'], [key('brake'), 'BRAKE'],
    [`${go} ${go} ${go}`, 'PUSH-START ON THE BEAT'], [drift, 'HOP ON'], [`HOLD ${drift}`, 'DRIFT, LET GO TO BOOST'],
    [`${key('throw')} / CLICK`, 'THROW THE TOP GOOD'], [key('horn'), 'HORN'], [`${key('pause')}  ${key('restart')}`, 'PAUSE, RESTART'],
  ];
}

const THUMB_PADS = [
  ['ARROWS', 'STEER (THE CART DRIVES ITSELF)'], ['PUSH, HOP ON', 'PUSH-START ON THE BEAT'],
  ['HOLD DRIFT', 'DRIFT, LET GO TO BOOST'], ['THROW', 'THROW THE TOP GOOD'],
];

export const howToPlayCard = {
  title: 'HOW TO PLAY',

  html({ settings }) {
    const controls = isTouchDevice ? THUMB_PADS : listKeys(settings.keys);
    const keys = controls.map(([key, action]) => `<div><kbd>${key}</kbd><span>${action}</span></div>`);
    return `
      <div class="rule-row">
        <div class="rule"><div class="rule-picture">${goodsPicture('tv')}</div><b>1. GRAB GOODS</b><p>DRIVE INTO THEM. A FULL CART IS WORTH MORE BUT TURNS SLOWER.</p></div>
        <div class="rule"><div class="rule-picture">${goodsPicture('watermelon')}</div><b>2. THROW THEM</b><p>EVERY GOOD IS A WEAPON. THROW IT AND ITS PRICE IS GONE.</p></div>
        <div class="rule"><div class="rule-picture rule-burst">${priceBurst()}<b>×5</b></div><b>3. CHECK OUT</b><p>GOODS × 5 IF YOU CROSS FIRST. ×3 AND FALLING FOR THE REST.</p></div>
      </div>
      <p class="rule-note">THE HIGHEST TOTAL DUE WINS. CARTS WITH LOAD ${EXPRESS_LANE.maxLoad} OR LESS MAY USE THE EXPRESS LANE.</p>
      <div class="key-list${isTouchDevice ? ' key-list--thumbs' : ''}">${keys.join('')}</div>`;
  },
};
