// Bottom-left card: how heavy the cart is, and whether the EXPRESS lane will still take it.

import { findParts, print } from './price-lettering.js';
import { EXPRESS_LANE } from './tuning.js';

const NEARLY_FULL = 0.85;

function describeWeight(load, capacity) {
  if (load <= EXPRESS_LANE.maxLoad) return 'light';
  return load < capacity * NEARLY_FULL ? 'heavy' : 'full';
}

export function createLoadBar(corner) {
  corner.innerHTML = `
    <div class="speed-tag paper-card"><b data-part="speed">0</b> M/S</div>
    <div class="load-card paper-card">
      <div class="load-head"><span class="print-label">CART LOAD</span><span class="load-count" data-part="count"></span></div>
      <div class="load-bar" data-part="bar"></div>
      <div class="express-scale" data-part="scale">
        <i class="express-tick" data-part="tick"></i>
        <span class="express-note" data-part="express">EXPRESS ≤${EXPRESS_LANE.maxLoad}</span>
        <span class="load-warning" data-part="warning"></span>
      </div>
    </div>`;
  const parts = findParts(corner);
  let shownLoad = null;

  function ruleCells(capacity) {
    parts.bar.innerHTML = '<i class="load-cell"></i>'.repeat(capacity);
    const limitAt = `${(EXPRESS_LANE.maxLoad / capacity) * 100}%`;
    parts.tick.style.left = limitAt;
    parts.scale.style.setProperty('--express-at', limitAt);
  }

  function update({ load, loadCap, speed }) {
    print(parts.speed, speed);
    if (shownLoad === `${load}/${loadCap}`) return;
    shownLoad = `${load}/${loadCap}`;

    if (parts.bar.childElementCount !== loadCap) ruleCells(loadCap);
    const weight = describeWeight(load, loadCap);
    parts.bar.dataset.weight = weight;
    [...parts.bar.children].forEach((cell, i) => cell.classList.toggle('is-filled', i < load));
    parts.count.innerHTML = `${load}<small>/${loadCap}</small>`;
    parts.express.classList.toggle('is-open', weight === 'light');
    print(parts.warning, load === loadCap ? 'CART FULL' : weight === 'full' ? 'NEARLY FULL' : '');
  }

  return { update };
}
