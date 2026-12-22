// Running order under the place card: the top four plus the player, with live cart value.

import { getBasketValue } from './cart-load.js';
import { dollars, findParts, print, shortName } from './price-lettering.js';

const ROWS = 5;

export function inkOf(racer) {
  return `#${racer.spec.colorHex.toString(16).padStart(6, '0')}`;
}

function pickRacers(racers) {
  const order = [...racers].sort((a, b) => a.liveRank - b.liveRank);
  const shown = order.slice(0, ROWS);
  const player = order.find((racer) => racer.isPlayer);
  if (!shown.includes(player)) shown[ROWS - 1] = player;
  return shown;
}

export function createStandingsStrip(card) {
  card.innerHTML = `<div class="order-row">
      <span data-part="place"></span><i class="order-chip" data-part="chip"></i>
      <span class="order-name" data-part="name"></span><span class="order-value" data-part="value"></span>
    </div>`.repeat(ROWS);
  const rows = [...card.children].map((row) => ({ row, ...findParts(row) }));

  function update(racers) {
    pickRacers(racers).forEach((racer, i) => {
      const { row, place, chip, name, value } = rows[i];
      row.classList.toggle('is-player', racer.isPlayer);
      print(place, racer.liveRank);
      print(name, shortName(racer.name));
      print(value, dollars(getBasketValue(racer.basket)));
      if (chip.dataset.racer !== racer.id) {
        chip.dataset.racer = racer.id;
        chip.style.background = inkOf(racer);
      }
    });
  }

  return { update };
}
