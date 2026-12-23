// Bottom-left corner: speed and boost bottle on top, below them how heavy the cart is and whether the EXPRESS
// lane will still take it.

import { createFizzBottle } from './fizz-bottle.js';
import { findParts, print } from './price-lettering.js';
import { EXPRESS_LANE, SMASH } from './tuning.js';

const NEARLY_FULL = 0.85;

function describeWeight(load, capacity) {
  if (load <= EXPRESS_LANE.maxLoad) return 'light';
  return load < capacity * NEARLY_FULL ? 'heavy' : 'full';
}

export function createLoadBar(corner, keyFor) {
  corner.innerHTML = `
    <div class="speed-row">
      <div class="speed-tag paper-card" data-part="speedTag"><b data-part="speed">0</b><span>KM/H</span></div>
      <div class="fizz-card" data-part="fizz"></div>
    </div>
    <div class="load-card paper-card" data-part="card">
      <div class="load-head"><span class="print-label">CART LOAD</span><span class="load-count" data-part="count"></span></div>
      <div class="load-bar" data-part="bar"></div>
      <div class="express-scale" data-part="scale">
        <i class="express-tick" data-part="tick"></i>
        <span class="express-note" data-part="express">EXPRESS ≤${EXPRESS_LANE.maxLoad}</span>
        <i class="express-tick" data-part="smashTick"></i>
        <span class="smash-note" data-part="smash">SMASH ${SMASH.minLoad}+</span>
        <span class="load-warning" data-part="warning"></span>
      </div>
    </div>`;
  const parts = findParts(corner);
  const bottle = createFizzBottle(parts.fizz, keyFor);
  let shownLoad = null;

  function ruleCells(capacity) {
    parts.bar.innerHTML = '<i class="load-cell"></i>'.repeat(capacity);
    const limitAt = `${(EXPRESS_LANE.maxLoad / capacity) * 100}%`;
    parts.tick.style.left = limitAt;
    parts.scale.style.setProperty('--express-at', limitAt);
    const smashAt = `${(SMASH.minLoad / capacity) * 100}%`;
    parts.smashTick.style.left = smashAt;
    parts.scale.style.setProperty('--smash-at', smashAt);
  }

  function update({ load, loadCap, kmh, isBoosting, fizz }) {
    print(parts.speed, kmh);
    parts.speedTag.classList.toggle('is-boosting', isBoosting);
    bottle.update(fizz);
    if (shownLoad === `${load}/${loadCap}`) return;
    shownLoad = `${load}/${loadCap}`;

    if (parts.bar.childElementCount !== loadCap) ruleCells(loadCap);
    const weight = describeWeight(load, loadCap);
    parts.bar.dataset.weight = weight;
    [...parts.bar.children].forEach((cell, i) => cell.classList.toggle('is-filled', i < load));
    parts.count.innerHTML = `${load}<small>/${loadCap}</small>`;
    parts.express.classList.toggle('is-open', weight === 'light');
    parts.smash.classList.toggle('is-ready', load >= SMASH.minLoad);
    print(parts.warning, load === loadCap ? 'FULL' : '');
  }

  return { update, refuseBoost: bottle.refuse };
}
