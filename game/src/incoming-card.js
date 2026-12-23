// The warning card at the edge of the screen a thrown melon or turkey comes from. The arrow points at it.

import { findParts, print } from './price-lettering.js';
import { GOODS_CATALOG } from './tuning.js';

const STAYS_SEC = 0.3; // of the race, so that a near miss does not make it flicker

export function createIncomingCard(slot) {
  slot.innerHTML = `
    <div class="incoming-card paper-card" data-part="card" role="alert" hidden>
      <svg class="incoming-sign" viewBox="0 0 44 40" aria-hidden="true"><path d="M22 4L41 36H3Z"/><path class="incoming-mark" d="M22 14V25M22 30V31"/></svg>
      <b data-part="name"></b>
      <svg class="incoming-arrow" data-part="arrow" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3L36 20H27V37H13V20H4Z"/></svg>
    </div>`;
  const { card, name, arrow } = findParts(slot);
  let shownUid = null;
  let secLeft = 0;

  // A card stays where it came up, even if the melon swings round the cart.
  function putUp({ uid, kind, edge }) {
    shownUid = uid;
    card.dataset.edge = edge;
    print(name, `${GOODS_CATALOG[kind].shortLabel}!`);
  }

  function update({ incoming }, dt) {
    if (incoming) {
      if (incoming.uid !== shownUid || card.hidden) putUp(incoming);
      arrow.style.transform = `rotate(${Math.round((incoming.from * 180) / Math.PI)}deg)`;
      secLeft = STAYS_SEC;
    } else secLeft -= dt;
    card.hidden = secLeft <= 0;
  }

  return { update, reset: () => { secLeft = 0; card.hidden = true; } };
}
