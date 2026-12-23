// The boost meter: a soda bottle lying on its side beside the speed tag. Three compartments fill with orange
// fizz; each full one is a boost, and one press of the boost key pops it out through the neck.

import { play, shake } from './card-motion.js';
import { findParts, print } from './price-lettering.js';

const COMPARTMENTS = 3;
const GLASS = 'M10 6H112C128 6 134 19 150 19H172V37H150C134 37 128 50 112 50H10Q4 50 4 44V12Q4 6 10 6Z';
const FIZZ_LONG = 140; // of the drawing: the neck stays empty
const BUBBLES = [[20, 38], [33, 20], [46, 33], [66, 40], [74, 18], [88, 30], [106, 22], [116, 37], [130, 28]];

const BOTTLE = `
  <svg class="fizz-bottle" viewBox="0 0 192 56" aria-hidden="true">
    <clipPath id="bottle-glass"><path d="${GLASS}"/></clipPath>
    <path class="fizz-glow" d="${GLASS}"/>
    <g clip-path="url(#bottle-glass)">
      <rect width="192" height="56" class="fizz-empty"/>
      <rect x="4" width="${FIZZ_LONG}" height="56" class="fizz-rising" data-part="rising"/>
      <rect x="4" width="${FIZZ_LONG}" height="56" class="fizz-ready" data-part="ready"/>
      ${BUBBLES.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${2.4 + (i % 3)}"/>`).join('')}
      <path class="fizz-shine" d="M14 14H104"/>
      <path class="fizz-marks" d="M50.7 0V56M97.3 0V56"/>
    </g>
    <path class="fizz-glass" d="${GLASS}"/>
    <rect class="fizz-cap" data-part="cap" x="172" y="15" width="16" height="26" rx="2"/>
  </svg>`;

export function createFizzBottle(card, keyFor) {
  card.innerHTML = `${BOTTLE}<span class="key-cap" data-part="key"></span>`;
  const parts = findParts(card);
  let shown = 0;

  function update(fizz) {
    print(parts.key, keyFor('boost'));
    if (fizz === shown) return;
    if (shown - fizz > 0.9) popOne();
    const ready = Math.floor(fizz + 1e-6);
    if (ready > Math.floor(shown + 1e-6)) play(parts.key, [{ scale: 1.5 }, { scale: 1 }], 300);
    shown = fizz;
    parts.rising.style.transform = `scaleX(${(fizz / COMPARTMENTS).toFixed(3)})`;
    parts.ready.style.transform = `scaleX(${(ready / COMPARTMENTS).toFixed(3)})`;
    card.classList.toggle('is-ready', ready > 0);
  }

  function popOne() {
    play(card, [{ rotate: '0deg' }, { rotate: '-9deg', translate: '-0.6rem 0' }, { rotate: '5deg' }, { rotate: '0deg' }], 340);
    play(parts.cap, [{ translate: 0 }, { translate: '34px -10px', rotate: '40deg' }, { translate: 0 }], 420);
  }

  return { update, refuse: () => shake(card) };
}
