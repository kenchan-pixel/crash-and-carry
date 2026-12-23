// Title screen: the front page of this week's STACKLEBY flyer.

import { CIRCUIT_LIST } from './circuits/index.js';
import { cartLevel, upgradesReady } from './cart-level.js';
import { shopperOf } from './cart-style.js';
import { CUP_SCHEDULE, STORE_CUP } from './cup-progress.js';
import { departmentOf } from './circuits/departments.js';
import { getAlbumSummary } from './goods-album.js';
import { goodsPicture } from './goods-pictures.js';
import { THROW_EFFECTS } from './next-item-card.js';
import { priceBurst } from './price-burst.js';
import { dollars, findParts, print, stopwatch } from './price-lettering.js';
import { isNewcomer } from './shopper-progress.js';
import { TRACK_PICKER, createTrackPicker } from './track-picker.js';
import { GOODS_CATALOG } from './tuning.js';

function offerCard(goodId) {
  const { name, effect } = THROW_EFFECTS[goodId];
  return `<div class="flyer-offer">
      <div class="offer-picture">${goodsPicture(goodId)}</div>
      <div class="offer-words"><b>${name}</b><span class="offer-price">${dollars(GOODS_CATALOG[goodId].price)}</span><span>${effect}</span></div>
    </div>`;
}

const FRONT_PAGE = `
  <section class="flyer" aria-label="CRASH &amp; CARRY">
    <div class="flyer-page paper-card">
      <div class="flyer-masthead"><span>STACKLEBY DISCOUNT HYPERMARKET</span><span data-part="record"></span></div>
      <h1 class="flyer-logo"><span>CRASH</span><span><small>&amp;</small>CARRY</span></h1>
      <div class="flyer-burst">${priceBurst({ points: 18, depth: 0.16 })}<b>BUY ONE,<br>GET<br>WRECKED!</b></div>
      <div class="flyer-start">
        <button type="button" class="print-btn print-btn--primary start-btn" data-part="firstDay"><b>FIRST DAY</b><span>60 SECONDS WITH THE MANAGER</span></button>
        <button type="button" class="print-btn print-btn--primary start-btn" data-part="start"><b data-part="startWord"></b><span data-part="startNote"></span></button>
        <button type="button" class="print-btn print-btn--teal cup-btn" data-part="cup"><b>5&#8288;-&#8288;RACE CUP</b><span data-part="cupNote"></span></button>
        <button type="button" class="print-btn new-cup-btn" data-part="newCup">NEW<br>CUP</button>
      </div>
      <div class="flyer-tracks">
        <div class="tracks-head"><p data-part="question"></p>
          <button type="button" class="reverse-btn" data-card="directory">STORE DIRECTORY: ALL ${CIRCUIT_LIST.length} TRACKS</button>
          <button type="button" class="reverse-btn" data-part="reverse"></button></div>
        ${TRACK_PICKER}
      </div>
      <div class="flyer-links">
        <button type="button" class="print-btn print-btn--mustard" data-card="howToPlay">HOW TO PLAY</button>
        <button type="button" class="print-btn" data-part="trainAgain">FIRST DAY</button>
        <button type="button" class="print-btn" data-card="album">ALBUM <span data-part="album"></span></button>
        <button type="button" class="print-btn" data-card="settings">SETTINGS</button>
        <button type="button" class="print-btn" data-card="credits">CREDITS</button>
      </div>
    </div>
    <button type="button" class="my-cart-btn" data-card="myCart"><b>MY CART</b><span data-part="myCart"></span><em data-part="upgradeReady" hidden>UPGRADE<br>READY!</em></button>
    <div class="flyer-modes">
      <button type="button" class="mode-coupon mode-coupon--teal" data-part="lastBasket"><b>LAST BASKET</b><span>LOWEST 2 LEAVE EACH LAP</span></button>
      <button type="button" class="mode-coupon mode-coupon--orange" data-part="spree"><b>90 SEC SPREE</b><span data-part="spreeNote"></span></button>
      <button type="button" class="mode-coupon" data-part="timeTrial"><b>TIME TRIAL</b><span data-part="timeTrialNote"></span></button>
    </div>
    <div class="flyer-offers torn-top">${Object.keys(GOODS_CATALOG).map(offerCard).join('')}</div>
  </section>`;

export function createTitleScreen(root, { progress, bestTimes, onStart, onCup, onOpenCard }) {
  root.innerHTML = FRONT_PAGE;
  const parts = findParts(root);
  let circuitId = CIRCUIT_LIST[0].id;
  let reverse = false;
  const picker = createTrackPicker(parts, pickTrack);

  function pickTrack(id) {
    circuitId = id;
    showChoice();
  }

  function showChoice() {
    picker.show(circuitId, reverse, progress.load());
    const { name } = CIRCUIT_LIST.find((circuit) => circuit.id === circuitId);
    print(parts.startNote, `${name}${reverse ? ' REVERSE' : ''} · 3 LAPS`);
    print(parts.reverse, `REVERSE ${reverse ? 'ON' : 'OFF'}`);
    parts.reverse.setAttribute('aria-pressed', reverse);
    const best = bestTimes.get(circuitId, reverse);
    print(parts.timeTrialNote, best ? `BEST ${stopwatch(best.time)}` : '3 LAPS, NO TIME YET');
  }

  function isCupRunning() {
    const { cup } = progress.load();
    return cup.active && !cup.finished;
  }

  function showRecords() {
    const saved = progress.load();
    const { cup, album, bestTotalDue, bestSpree } = saved;
    print(parts.myCart, `${shopperOf(saved).name} · LEVEL ${cartLevel(saved)}`);
    parts.upgradeReady.hidden = upgradesReady(saved) === 0;
    const cupRunning = isCupRunning();
    const cupName = cup.cupId === STORE_CUP ? 'CONTINUE' : departmentOf(cup.cupId).name;
    print(parts.cupNote, cupRunning ? `${cupName} RACE ${cup.raceIndex + 1} OF ${CUP_SCHEDULE.length}` : 'WIN THE MOST POINTS');
    parts.newCup.hidden = !cupRunning;
    const { unlockedCount, totalCount } = getAlbumSummary(album);
    print(parts.album, `${unlockedCount}/${totalCount}`);
    print(parts.spreeNote, bestSpree > 0 ? `BEST $${bestSpree}` : 'RING UP ALL YOU CAN');
    const record = bestTotalDue > 0 ? `BEST TOTAL ${bestTotalDue}` : 'WEEKLY SPECIAL 1978';
    print(parts.record, progress.isKeptAfterVisit() ? record : 'NOT SAVED: THIS VISIT ONLY');
  }

  // On a first visit the training is the big button and the race stands beside it.
  function showMainButton() {
    const isNew = isNewcomer(progress.load());
    root.firstElementChild.classList.toggle('is-newcomer', isNew);
    print(parts.startWord, isNew ? 'QUICK RACE' : 'START');
    parts.firstDay.hidden = !isNew;
    parts.trainAgain.hidden = isNew;
    return isNew ? parts.firstDay : parts.start;
  }

  const start = () => onStart({ circuitId, reverse });
  const train = () => onStart({ mode: 'first-day' });
  parts.firstDay.addEventListener('click', train);
  parts.trainAgain.addEventListener('click', train);
  parts.start.addEventListener('click', start);
  parts.lastBasket.addEventListener('click', () => onStart({ circuitId, reverse, mode: 'last-basket' }));
  parts.spree.addEventListener('click', () => onStart({ circuitId, reverse, mode: 'spree' }));
  parts.timeTrial.addEventListener('click', () => onStart({ circuitId, reverse, mode: 'time-trial' }));
  parts.cup.addEventListener('click', () => onCup({ cupId: isCupRunning() ? null : STORE_CUP }));
  parts.newCup.addEventListener('click', () => onCup({ reset: true }));
  parts.reverse.addEventListener('click', () => { reverse = !reverse; showChoice(); });
  for (const link of root.querySelectorAll('[data-card]')) {
    link.addEventListener('click', () => onOpenCard(link.dataset.card));
  }

  return {
    pressMain: () => showMainButton().click(),
    pickTrack,
    pickedTrack: () => circuitId,
    showRecords,
    focusStart: () => parts.start.focus(),
    show() {
      showChoice();
      showRecords();
      root.hidden = false;
      showMainButton().focus();
    },
    hide: () => { root.hidden = true; },
  };
}
