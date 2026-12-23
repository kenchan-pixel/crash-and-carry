// The countdown push-start: three lamps, one for each beep, and a HOP lamp for GO. A ring closes on the lamp
// whose turn it is and touches it exactly on the beat. A missed beat gets a plain dash, never a scolding.

import { pop } from './card-motion.js';
import { findParts, print } from './price-lettering.js';

const RING_REACH = 0.85; // how much wider than its lamp the ring is one whole beat ahead

export function ringSize({ toNextBeatSec, beatGapSec }) {
  const share = Math.max(0, Math.min(1, toNextBeatSec / Math.max(0.1, beatGapSec)));
  return 1 + RING_REACH * share;
}

export function createPushStartPrompt(card, { touch, keyFor }) {
  card.innerHTML = `
    <div class="push-words"><span class="push-order" data-part="order"></span><span class="push-verdict" data-part="verdict"></span></div>
    <div class="push-lamps" data-part="lamps"></div>`;
  const parts = findParts(card);
  let lamps = [];
  let shownMarks = [];

  function hangLamps(count) {
    parts.lamps.innerHTML = Array.from({ length: count }, (_, i) => {
      const isHop = i === count - 1;
      return `<div class="push-lamp${isHop ? ' push-lamp--hop' : ''}"><i class="push-ring" data-part="ring"></i><b class="key-cap" data-part="key"></b><span class="push-mark" data-part="mark"></span><small>${isHop ? 'GO: HOP ON' : count - 1 - i}</small></div>`;
    }).join('');
    lamps = [...parts.lamps.children].map((lamp) => ({ lamp, ...findParts(lamp) }));
    shownMarks = lamps.map(() => null);
  }

  function showMark(i, mark) {
    if (shownMarks[i] === mark) return;
    shownMarks[i] = mark;
    const { lamp, mark: sign } = lamps[i];
    lamp.classList.toggle('is-good', mark === 'good');
    lamp.classList.toggle('is-missed', mark === 'miss');
    print(sign, mark === 'good' ? '✓' : mark === 'miss' ? '–' : '');
    if (mark === 'good') pop(lamp, 1.25, 260);
  }

  function update(push) {
    card.hidden = !push;
    if (!push) return;
    if (lamps.length !== push.beats + 1) hangLamps(push.beats + 1);
    const [pushKey, hopKey] = touch ? ['PUSH', 'HOP'] : [keyFor('drive'), keyFor('drift')];
    print(parts.order, push.isHopStep ? `${hopKey} ON GO: HOP ON!` : `TAP ${pushKey} ON EVERY BEEP`);
    const verdict = push.autoPush ? 'AUTO PUSH' : push.verdict ?? '';
    parts.verdict.hidden = !verdict;
    print(parts.verdict, verdict);
    card.classList.toggle('is-hop', push.isHopStep);
    lamps.forEach(({ lamp, key, ring }, i) => {
      const isNow = i === push.current && !push.done[i];
      lamp.classList.toggle('is-now', isNow);
      print(key, i === push.beats ? hopKey : pushKey);
      showMark(i, push.done[i] ?? null);
      ring.hidden = !isNow || push.toNextBeatSec > push.beatGapSec;
      if (isNow) ring.style.transform = `scale(${ringSize(push).toFixed(3)})`;
    });
  }

  return { update };
}
