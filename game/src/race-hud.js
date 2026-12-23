// Race HUD: lays the paper cards out in the corners and feeds each one the live race readings.

import { createAisleMinimap } from './aisle-minimap.js';
import { createCoachCard } from './coach-card.js';
import { createCountdownBurst } from './countdown-burst.js';
import { createDriftMeter } from './drift-meter.js';
import { createIncomingCard } from './incoming-card.js';
import { createLastBasketStrip } from './last-basket-strip.js';
import { createLiveTotals } from './live-totals.js';
import { createLoadBar } from './load-bar.js';
import { createNextItemCard } from './next-item-card.js';
import { findParts, print } from './price-lettering.js';
import { createPushStartPrompt } from './push-start-prompt.js';
import { createRacePositionCard } from './race-position-card.js';
import { createSpreeCards } from './spree-cards.js';
import { createStandingsStrip } from './standings-strip.js';
import { createStoreNotices } from './store-notices.js';
import { createTimeTrialCards } from './time-trial-cards.js';
import { createTillRank } from './till-rank.js';
import { createTotalDueSum } from './total-due-sum.js';
import { CIRCUIT_LIST, SHORTCUT_COUNT } from './circuits/index.js';
import { DEPARTMENTS } from './circuits/departments.js';

const RIBBON_TEXT = `LOAD UP TO GET RICH · THROW IT TO CATCH UP · SMASH SHORTCUTS OPEN · ${CIRCUIT_LIST.length} TRACKS · ${SHORTCUT_COUNT} SHORTCUTS`;

// onSwap: on touch screens a tap on the next-good card swaps the goods.
export function createRaceHud(container, { touch, keyFor, onSwap }) {
  container.innerHTML = `
    <div class="position-corner">
      <div class="position-row" data-part="position"></div>
      <div class="till-rank paper-card" data-part="tillRank"></div>
      <div class="running-order paper-card" data-part="standings"></div>
      <div class="running-order paper-card" data-part="baskets" hidden></div>
      <div class="running-order paper-card" data-part="spreeOrder" hidden></div>
      <div class="running-order paper-card" data-part="trialTimes" hidden></div>
      <div class="coach-card paper-card" data-part="coach" hidden></div>
    </div>
    <div class="map-corner">
      <div class="shopping-list paper-card" data-part="list"><small data-part="listHead"></small><span data-part="listGoal"></span></div>
      <div class="aisle-map paper-card"><canvas data-part="map"></canvas><div class="aisle-map-key" data-part="mapKey">EXPRESS SHORTCUT</div><div class="aisle-map-name" data-part="aisle"></div><div class="aisle-map-number" data-part="aisleNumber"></div></div>
    </div>
    <div class="load-corner" data-part="load"></div>
    <div class="till-corner" data-part="till"></div>
    <div class="till-corner" data-part="spreeTill" hidden></div>
    <div class="till-corner" data-part="trialClock" hidden></div>
    <div class="drift-meter paper-card" data-part="drift" hidden></div>
    <div class="countdown-burst" data-part="burst" hidden></div>
    <div class="push-start paper-card torn-top" data-part="push" hidden></div>
    <div class="next-good-corner" data-part="next"></div>
    <div class="flyer-ribbon" data-part="ribbon"><b>CRASH &amp; CARRY</b><span>${RIBBON_TEXT}</span></div>
    <div data-part="incoming"></div>
    <div data-part="notices"></div>`;
  const parts = findParts(container);

  const position = createRacePositionCard(parts.position);
  const standings = createStandingsStrip(parts.standings);
  const tillRank = createTillRank(parts.tillRank);
  const lastBasket = createLastBasketStrip(parts.baskets);
  const spree = createSpreeCards({ orderCard: parts.spreeOrder, tillCorner: parts.spreeTill });
  const timeTrial = createTimeTrialCards({ clockCorner: parts.trialClock, timesCard: parts.trialTimes });
  const coach = createCoachCard(parts.coach, { touch, keyFor });
  const minimap = createAisleMinimap(parts.map);
  const loadBar = createLoadBar(parts.load, keyFor);
  const totalDue = createTotalDueSum(parts.till);
  const drift = createDriftMeter(parts.drift);
  // With a mouse the meter stands in the row of the speed and the bottle, however wide the key on it is
  if (!touch) container.querySelector('.speed-row').append(parts.drift);
  const pushStart = createPushStartPrompt(parts.push);
  const countdownBurst = createCountdownBurst(parts.burst, { touch, keyFor });
  const nextItem = createNextItemCard(parts.next, keyFor);
  const incoming = createIncomingCard(parts.incoming);
  const notices = createStoreNotices(parts.notices);
  const liveTotals = createLiveTotals();
  let lastSec = 0;

  if (touch) parts.next.addEventListener('pointerdown', onSwap);

  function startOver() {
    for (const card of [position, standings, tillRank, lastBasket, spree, totalDue, incoming]) card.reset();
  }

  function update(race) {
    if (race.raceSec < lastSec) startOver();
    const dt = Math.max(0, race.raceSec - lastSec);
    lastSec = race.raceSec;
    const totals = liveTotals.read(race.racers, race);

    parts.mapKey.classList.toggle('is-open', race.smashes?.size > 0);
    print(parts.mapKey, race.smashes?.size > 0 ? 'SMASHED: OPEN TO ALL' : 'EXPRESS SHORTCUT');
    minimap.update(race.circuit, race.racers, race.timeTrial?.ghostPose, race.smashes); // first: it asks for its size
    position.update(race);
    container.classList.toggle('is-time-trial', Boolean(race.timeTrial));
    container.classList.toggle('is-first-day', Boolean(race.firstDay));
    parts.coach.hidden = !race.firstDay;
    parts.standings.hidden = Boolean(race.lastBasket || race.spree || race.timeTrial || race.firstDay);
    parts.tillRank.hidden = parts.standings.hidden;
    parts.baskets.hidden = !race.lastBasket;
    parts.spreeOrder.hidden = !race.spree;
    parts.spreeTill.hidden = !race.spree || Boolean(race.pushPrompt);
    parts.trialTimes.hidden = !race.timeTrial;
    parts.trialClock.hidden = !race.timeTrial || Boolean(race.pushPrompt);
    if (race.lastBasket) lastBasket.update(race, dt);
    else if (race.spree) spree.update(race, dt);
    else if (race.timeTrial) timeTrial.update(race.timeTrial);
    else if (race.firstDay) coach.update(race.firstDay);
    else {
      standings.update(totals, dt);
      tillRank.update(totals, dt);
    }
    loadBar.update(race);
    totalDue.update(totals.find(({ racer }) => racer.isPlayer), race, dt);
    drift.update(race.drift);
    pushStart.update(race.pushPrompt);
    countdownBurst.update(race.pushPrompt);
    parts.till.hidden = Boolean(race.pushPrompt || race.timeTrial || race.spree);
    nextItem.update(race, dt);
    incoming.update(race, dt);
    notices.update(race, dt);
    parts.list.classList.toggle('is-done', race.shoppingList.done);
    print(parts.listHead, race.shoppingList.done ? '✓ SHOPPING LIST' : 'SHOPPING LIST');
    print(parts.listGoal, race.shoppingList.label);
    container.classList.toggle('is-on-grid', Boolean(race.pushPrompt) && race.raceSec <= 0);
    print(parts.aisle, race.trackName);
    print(parts.aisleNumber, `TRACK ${CIRCUIT_LIST.findIndex(({ id }) => id === race.trackId) + 1} OF ${CIRCUIT_LIST.length}`);
  }

  return {
    update,
    show: () => { container.hidden = false; },
    hide: () => { notices.clear(); container.hidden = true; },
    showToast: notices.announce,
    clearToast: notices.clear,
    refuseBoost: loadBar.refuseBoost,
  };
}
