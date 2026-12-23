// How to play: the three rules of the sale, the controls, and the moves that win races.

import { goodsPicture } from './goods-pictures.js';
import { keyName } from './key-bindings.js';
import { priceBurst } from './price-burst.js';
import { isTouchDevice } from './touch-controls.js';
import { EXPRESS_LANE, GOODS_CATALOG, SMASH } from './tuning.js';

function listKeys(bindings) {
  const key = (control) => keyName(bindings[control][0]);
  const [go, drift] = [key('drive'), key('drift')];
  return [
    [`${go} ${key('left')} ${key('brake')} ${key('right')}`, 'DRIVE, STEER, BRAKE'], [`HOLD ${drift}`, 'DRIFT, LET GO TO SHOOT OUT'],
    [key('boost'), 'POP THE BOTTLE: BOOST'], [`${key('throw')} / CLICK`, 'THROW THE TOP GOOD'],
    [`${key('swap')} / WHEEL`, 'SWAP TO ANOTHER GOOD'], [`${key('brake')} + ${key('throw')}`, 'MELON OR TURKEY: BEHIND YOU'],
    [`${key('pause')}  ${key('restart')}`, 'PAUSE, RESTART'], [key('horn'), 'HORN'],
  ];
}

const THUMB_PADS = [
  ['ARROWS', 'STEER (THE CART DRIVES ITSELF)'], ['HOLD DRIFT', 'DRIFT, LET GO TO SHOOT OUT'],
  ['BOOST', 'POP THE BOTTLE FOR SPEED'], ['THROW', 'THROW THE TOP GOOD'],
  ['TAP THE GOODS CARD', 'SWAP TO ANOTHER GOOD'], ['PULL THROW DOWN', 'MELON OR TURKEY: BEHIND YOU'],
];

const goodUse = ({ id, shortLabel, does }) => `<li>${goodsPicture(id)}<span><b>${shortLabel}</b> ${does}</span></li>`;
const trick = (title, text) => `<li><b>${title}</b> ${text}</li>`;

export const howToPlayCard = {
  title: 'HOW TO PLAY',

  html({ settings }) {
    const go = isTouchDevice ? 'PUSH' : keyName(settings.keys.drive[0]);
    const hop = isTouchDevice ? 'HOP ON' : keyName(settings.keys.drift[0]);
    const stunt = isTouchDevice ? 'DRIFT' : hop;
    const controls = isTouchDevice ? THUMB_PADS : listKeys(settings.keys);
    const keys = controls.map(([key, action]) => `<div><kbd>${key}</kbd><span>${action}</span></div>`);
    return `
      <div class="rule-row">
        <div class="rule"><div class="rule-picture">${goodsPicture('tv')}</div><b>1. GRAB GOODS</b><p>DRIVE INTO THEM. A FULL CART IS WORTH MORE BUT SLOWER.</p></div>
        <div class="rule"><div class="rule-picture">${goodsPicture('watermelon')}</div><b>2. THROW THEM</b><p>EVERY GOOD IS A WEAPON. THROW IT AND ITS PRICE IS GONE.</p></div>
        <div class="rule"><div class="rule-picture rule-burst">${priceBurst()}<b>×5</b></div><b>3. CHECK OUT</b><p>GOODS × 5 IF YOU CROSS FIRST. ×3 AND FALLING FOR THE REST.</p></div>
      </div>
      <ul class="goods-uses">${Object.values(GOODS_CATALOG).map(goodUse).join('')}</ul>
      <p class="rule-note">THE HIGHEST TOTAL DUE WINS, NOT THE FASTEST CART.</p>
      <div class="key-list${isTouchDevice ? ' key-list--thumbs' : ''}">${keys.join('')}</div>
      <ul class="trick-list">
        ${trick('PUSH-START', `TAP ${go} ON THE THREE BEEPS, ${hop} ON GO.`)}
        ${trick('SLIPSTREAM', 'STAY RIGHT BEHIND A CART: IT PULLS YOU ALONG.')}
        ${trick('ARROW PADS', 'DRIVE OVER THEM FOR FREE SPEED.')}
        ${trick('EXPRESS GATE', `LOAD ${EXPRESS_LANE.maxLoad} OR LESS FLIES OVER IT (${stunt}: STUNT). ${SMASH.minLoad}+ AT SPEED SMASHES IT OPEN FOR ALL.`)}
      </ul>
      ${isTouchDevice ? '' : '<p class="rule-tip">GAMEPAD: STICK STEERS, A GO, LT BRAKE, RB DRIFT, X BOOST, Y SWAP, B THROW.</p>'}
      <p class="rule-tip">STEERING TOO QUICK OR TOO SLOW? THERE IS A SLIDER IN SETTINGS.</p>`;
  },
};
