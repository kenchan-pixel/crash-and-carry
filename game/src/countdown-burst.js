// The countdown in the middle of the screen: a price star slams down on every beat with 3, 2, 1, GO! on it, a ring
// closes on it until the next beat, and the key to press then hangs underneath. The next number tears the old one
// in half. Everything is worked out from the race clock, so a still picture of any tick shows the same.

import { GO_GONE_SEC, GO_LEAVES_SEC, createAnswerBook, nudgeSize, readBeat, ringShare, slamSize } from './countdown-beat.js';
import { priceBurst } from './price-burst.js';
import { findParts, print } from './price-lettering.js';

const LEAD_IN_SEC = 1; // FIRST DAY gives more time to read before the first beat
const TEAR_SEC = 0.34;
const PUNCH_SEC = 0.2;
const RING_REACH = 0.52; // how much wider than the star the ring is one whole beat ahead
const CALM_RING_REACH = 0.16;
const SHOCK_SEC = 0.36;

const isStill = () => document.body.classList.contains('reduced-motion');
const sheet = (part) => `<div class="beat-sheet" data-part="${part}">${priceBurst({ points: 18, depth: 0.17 })}${priceBurst({ points: 18, depth: 0.17 })}<b></b></div>`;

export function createCountdownBurst(layer, { touch, keyFor }) {
  layer.innerHTML = `
    <div class="beat-shock" data-part="shock">${priceBurst({ points: 14, depth: 0.42 })}</div>
    <div class="beat-half beat-half--left" data-part="left">${sheet('leftSheet')}</div>
    <div class="beat-half beat-half--right" data-part="right">${sheet('rightSheet')}</div>
    <i class="beat-ring" data-part="ring"></i>
    ${sheet('now')}
    <span class="beat-answer" data-part="answer"></span>
    <kbd class="beat-key" data-part="key"></kbd>`;
  const parts = findParts(layer);
  const answers = createAnswerBook();

  function printSheet(element, beat, beats) {
    print(element.lastElementChild, beat < 0 ? 'READY' : beat === beats ? 'GO!' : beats - beat);
    element.classList.toggle('is-go', beat === beats);
    element.classList.toggle('is-ready', beat < 0);
  }

  // Both halves fly off sideways and drop, turning as they go.
  function tear({ beat, sinceSec }, beats) {
    const share = sinceSec / TEAR_SEC;
    const isTearing = beat >= 0 && share < 1 && !isStill();
    for (const [side, half, half2] of [[-1, parts.left, parts.leftSheet], [1, parts.right, parts.rightSheet]]) {
      half.hidden = !isTearing;
      if (!isTearing) continue;
      printSheet(half2, beat - 1, beats);
      half.style.transform = `translate(${side * (6 + 34 * share)}em, ${-9 * share + 30 * share * share}em) rotate(${side * 46 * share}deg)`;
      half.style.opacity = Math.min(1, 2.4 * (1 - share));
    }
  }

  function closeRing({ toNextSec }, beatGapSec) {
    const share = ringShare(toNextSec, beatGapSec);
    parts.ring.hidden = toNextSec > beatGapSec;
    parts.ring.style.transform = `scale(${(1 + (isStill() ? CALM_RING_REACH : RING_REACH) * share).toFixed(3)})`;
  }

  // A tap punches the key in for a moment; after that the cap names the key for the beat that comes next.
  function showKey(push, answer, isGoing) {
    const isPunched = Boolean(answer) && answer.agoSec < PUNCH_SEC;
    const forBeat = isPunched ? answer.beat : push.current;
    const isHop = forBeat === push.beats;
    const names = touch ? ['PUSH', 'HOP'] : [keyFor('drive'), keyFor('drift')];
    parts.key.hidden = isGoing && !isPunched;
    print(parts.key, push.autoPush && !isHop ? 'AUTO' : names[Number(isHop)]);
    parts.key.classList.toggle('is-hop', isHop);
    parts.key.classList.toggle('is-in', isPunched);
    parts.key.classList.toggle('is-good', isPunched && answer.isGood);
  }

  function stickAnswer(push, answer) {
    parts.answer.hidden = !answer;
    if (!answer) return;
    print(parts.answer, !answer.isGood ? answer.word : push.autoPush && answer.beat < push.beats ? '✓' : '✓ GOOD!');
    parts.answer.classList.toggle('is-good', answer.isGood);
    parts.answer.style.scale = isStill() ? 1 : slamSize(answer.agoSec).toFixed(3);
  }

  function update(push) {
    const answer = answers.read(push);
    const beat = push && readBeat(push);
    const isGo = beat?.beat === push?.beats;
    layer.hidden = !push || (beat.beat < 0 && beat.toNextSec > LEAD_IN_SEC) || (isGo && beat.sinceSec > GO_GONE_SEC && !answer);
    // The other cards of the countdown jump on the beat as well
    layer.parentElement.style.setProperty('--beat-nudge', !beat || beat.beat < 0 || isStill() ? 1 : nudgeSize(beat.sinceSec).toFixed(3));
    if (layer.hidden) return;

    printSheet(parts.now, beat.beat, push.beats);
    parts.now.hidden = isGo && beat.sinceSec > GO_GONE_SEC;
    parts.now.style.transform = `scale(${isStill() || beat.beat < 0 ? 1 : slamSize(beat.sinceSec, isGo).toFixed(3)})`;
    parts.now.style.opacity = isGo ? Math.min(1, (GO_GONE_SEC - beat.sinceSec) / (GO_GONE_SEC - GO_LEAVES_SEC)) : 1;
    parts.shock.hidden = !isGo || beat.sinceSec > SHOCK_SEC || isStill();
    parts.shock.style.transform = `scale(${(1 + 3.2 * beat.sinceSec).toFixed(3)}) rotate(${(40 * beat.sinceSec).toFixed(1)}deg)`;
    tear(beat, push.beats);
    closeRing(beat, push.beatGapSec);
    showKey(push, answer, isGo && beat.sinceSec > GO_LEAVES_SEC);
    stickAnswer(push, answer);
  }

  return { update };
}
