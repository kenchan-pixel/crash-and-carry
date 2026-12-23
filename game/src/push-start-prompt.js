// The countdown's result stamps: a slim row at the bottom with one stamp for each beat, ticked when the tap was good.
// Every tick makes the launch faster. A missed beat gets a plain dash, never a scolding.

import { pop } from './card-motion.js';
import { findParts, print } from './price-lettering.js';

export function createPushStartPrompt(card) {
  card.innerHTML = '<span class="push-label" data-part="label"></span><div class="push-stamps" data-part="stamps"></div>';
  const parts = findParts(card);
  let stamps = [];
  let shownMarks = [];

  function layStamps(beats) {
    parts.stamps.innerHTML = '<b class="push-stamp"></b>'.repeat(beats + 1);
    stamps = [...parts.stamps.children];
    shownMarks = stamps.map(() => null);
  }

  function update(push) {
    card.hidden = !push;
    if (!push) return;
    if (stamps.length !== push.beats + 1) layStamps(push.beats);
    // Once the shopper has hopped on, the row says how good the start was
    const isOver = push.done[push.beats] !== null && push.verdict.endsWith('START');
    print(parts.label, isOver ? push.verdict : push.autoPush ? 'AUTO PUSH' : 'LAUNCH BOOST');
    parts.label.classList.toggle('is-over', isOver);
    stamps.forEach((stamp, i) => {
      const mark = push.done[i];
      print(stamp, mark === 'good' ? '✓' : mark === 'miss' ? '–' : i === push.beats ? 'GO' : push.beats - i);
      stamp.classList.toggle('is-good', mark === 'good');
      stamp.classList.toggle('is-missed', mark === 'miss');
      stamp.classList.toggle('is-now', !mark && i === push.current);
      if (mark === 'good' && shownMarks[i] !== 'good') pop(stamp, 1.35, 260);
      shownMarks[i] = mark;
    });
  }

  return { update };
}
