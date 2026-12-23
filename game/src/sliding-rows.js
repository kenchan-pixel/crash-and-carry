// The rows of the running order. Every shopper keeps one row for the whole race; when places change the rows
// slide past each other, the one going up in front, with an arrow beside the new place for a second.

import { createCountUp, play } from './card-motion.js';
import { dollars, findParts, print, shortName } from './price-lettering.js';

const ROW_REM = 2.7;
const ARROW_MS = 1000;

const ROW = `<div class="order-row is-away">
    <span class="order-place" data-part="place"></span><i class="order-arrow" data-part="arrow"></i>
    <i class="order-chip" data-part="chip"></i><span class="order-name" data-part="name"></span>
    <svg class="order-star" data-part="star" viewBox="0 0 24 24" aria-label="HIGHEST TOTAL"><path d="M12 1.6l3.1 6.8 7.4.8-5.5 5 1.5 7.3L12 17.8l-6.5 3.7L7 14.2l-5.5-5 7.4-.8z"/></svg>
    <span class="order-value" data-part="value"></span>
  </div>`;

export function inkOf(racer) {
  return `#${racer.spec.colorHex.toString(16).padStart(6, '0')}`;
}

export function createSlidingRows(card, rowCount) {
  const list = document.createElement('div');
  list.className = 'order-list';
  card.append(list);
  list.innerHTML = ROW.repeat(rowCount);
  const free = [...list.children].map((row) => ({ row, ...findParts(row), count: createCountUp(), slot: null, shownPlace: null }));
  const rowOf = new Map(); // racer id -> its row

  function rowFor(racer) {
    if (!rowOf.has(racer.id)) {
      const line = free.shift();
      rowOf.set(racer.id, line);
      line.chip.style.background = inkOf(racer);
      print(line.name, shortName(racer.name));
      line.row.classList.toggle('is-player', racer.isPlayer);
    }
    return rowOf.get(racer.id);
  }

  function reset() {
    for (const line of rowOf.values()) {
      sendAway(line);
      line.count.reset();
      line.shownPlace = null;
      free.push(line);
    }
    rowOf.clear();
  }

  function sendAway(line) {
    line.row.classList.add('is-away');
    line.slot = null;
  }

  function moveTo(line, slot, place) {
    if (line.slot !== null && line.shownPlace !== null && line.shownPlace !== place) {
      const isUp = place < line.shownPlace;
      line.row.classList.toggle('is-riser', isUp);
      line.arrow.classList.toggle('is-down', !isUp);
      line.arrow.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], ARROW_MS);
      play(line.row, [{ backgroundColor: isUp ? 'var(--gold)' : 'var(--tomato)' }, { backgroundColor: isUp ? 'var(--gold)' : 'var(--tomato)', offset: 0.4 }, {}], 420);
    }
    line.shownPlace = place;
    if (line.slot === slot) return;
    line.slot = slot;
    line.row.classList.remove('is-away');
    line.row.style.transform = `translateY(${(slot * ROW_REM).toFixed(1)}rem)`;
  }

  // entries, top row first: { racer, place, value, hasStar, isDanger }
  function show(entries, dt) {
    list.classList.toggle('is-fresh', rowOf.size === 0); // a new race opens in order, without sliding
    const shown = new Set(entries.map(({ racer }) => racer.id));
    for (const [id, line] of rowOf) if (!shown.has(id) && line.slot !== null) sendAway(line);
    entries.forEach(({ racer, place, value, hasStar = false, isDanger = false }, slot) => {
      const line = rowFor(racer);
      moveTo(line, slot, place);
      print(line.place, place);
      print(line.value, dollars(line.count.towards(value, dt)));
      line.star.classList.toggle('is-worn', hasStar);
      line.row.classList.toggle('is-danger', isDanger);
    });
  }

  return { show, reset };
}
