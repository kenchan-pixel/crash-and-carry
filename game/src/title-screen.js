// Title screen: the front page of this week's STACKLEBY flyer.

import { CIRCUIT_LIST } from './circuits/index.js';
import { CUP_SCHEDULE } from './cup-progress.js';
import { getAlbumSummary } from './goods-album.js';
import { goodsPicture } from './goods-pictures.js';
import { THROW_EFFECTS } from './next-item-card.js';
import { priceBurst } from './price-burst.js';
import { dollars, findParts, print, stopwatch } from './price-lettering.js';
import { isNewcomer } from './shopper-progress.js';
import { GOODS_CATALOG } from './tuning.js';

function offerCard(goodId) {
  const { name, effect } = THROW_EFFECTS[goodId];
  return `<div class="flyer-offer">
      <div class="offer-picture">${goodsPicture(goodId)}</div>
      <div class="offer-words"><b>${name}</b><span class="offer-price">${dollars(GOODS_CATALOG[goodId].price)}</span><span>${effect}</span></div>
    </div>`;
}

function departmentCoupon({ id, name, tag }, i) {
  return `<button type="button" class="department-coupon" data-department="${id}"><i>AISLE ${i + 1}</i><b>${name}</b><span>${tag}</span></button>`;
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
      <div class="flyer-departments">
        <div class="departments-head"><span>PICK A DEPARTMENT</span><button type="button" class="reverse-btn" data-part="reverse"></button></div>
        <div class="department-row" data-part="departments">${CIRCUIT_LIST.map(departmentCoupon).join('')}</div>
      </div>
      <div class="flyer-links">
        <button type="button" class="print-btn print-btn--mustard" data-card="howToPlay">HOW TO PLAY</button>
        <button type="button" class="print-btn" data-part="trainAgain">FIRST DAY</button>
        <button type="button" class="print-btn" data-card="album">GOODS ALBUM <span data-part="album"></span></button>
        <button type="button" class="print-btn" data-card="settings">SETTINGS</button>
        <button type="button" class="print-btn" data-card="credits">CREDITS</button>
      </div>
    </div>
    <div class="flyer-modes">
      <button type="button" class="mode-coupon mode-coupon--teal" data-part="lastBasket"><b>LAST BASKET</b><span>4 LAPS · LOWEST 2 LEAVE EACH LAP</span></button>
      <button type="button" class="mode-coupon" data-part="timeTrial"><b>TIME TRIAL</b><span data-part="timeTrialNote"></span></button>
    </div>
    <div class="flyer-offers torn-top">${Object.keys(GOODS_CATALOG).map(offerCard).join('')}</div>
  </section>`;

export function createTitleScreen(root, { progress, bestTimes, onStart, onCup, onOpenCard }) {
  root.innerHTML = FRONT_PAGE;
  const parts = findParts(root);
  const coupons = [...parts.departments.children];
  let circuitId = CIRCUIT_LIST[0].id;
  let reverse = false;

  function showChoice() {
    for (const coupon of coupons) coupon.setAttribute('aria-pressed', coupon.dataset.department === circuitId);
    const { name } = CIRCUIT_LIST.find((circuit) => circuit.id === circuitId);
    print(parts.startNote, `${name}${reverse ? ' REVERSE' : ''} · 3 LAPS`);
    print(parts.reverse, `REVERSE ${reverse ? 'ON' : 'OFF'}`);
    parts.reverse.setAttribute('aria-pressed', reverse);
    const best = bestTimes.get(circuitId, reverse);
    print(parts.timeTrialNote, `3 LAPS ALONE · ${best ? `BEST ${stopwatch(best.time)}` : 'NO TIME YET'}`);
  }

  function showRecords() {
    const { cup, album, bestTotalDue } = progress.load();
    const cupRunning = cup.active && !cup.finished;
    print(parts.cupNote, cupRunning ? `CONTINUE RACE ${cup.raceIndex + 1} OF ${CUP_SCHEDULE.length}` : 'WIN THE MOST POINTS');
    parts.newCup.hidden = !cupRunning;
    const { unlockedCount, totalCount } = getAlbumSummary(album);
    print(parts.album, `${unlockedCount}/${totalCount}`);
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
  parts.timeTrial.addEventListener('click', () => onStart({ circuitId, reverse, mode: 'time-trial' }));
  parts.cup.addEventListener('click', () => onCup({ reset: false }));
  parts.newCup.addEventListener('click', () => onCup({ reset: true }));
  parts.reverse.addEventListener('click', () => { reverse = !reverse; showChoice(); });
  for (const coupon of coupons) {
    coupon.addEventListener('click', () => { circuitId = coupon.dataset.department; showChoice(); });
  }
  for (const link of root.querySelectorAll('[data-card]')) {
    link.addEventListener('click', () => onOpenCard(link.dataset.card));
  }

  return {
    pressMain: () => showMainButton().click(),
    show() {
      showChoice();
      showRecords();
      root.hidden = false;
      showMainButton().focus();
    },
    hide: () => { root.hidden = true; },
  };
}
