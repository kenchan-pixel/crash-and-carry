// Rhythm strip for the running push-start: push on the beat, then hop into the seat.

import { findParts, print } from './price-lettering.js';

function moodOf(verdict) {
  if (/GOOD|PERFECT/.test(verdict)) return 'good';
  return /EARLY|OFF|CLUMSY/.test(verdict) ? 'bad' : 'plain';
}

export function createPushStartPrompt(card, { touch }) {
  const pushOrder = touch ? 'TAP PUSH ON THE BEAT' : 'TAP W ON THE BEAT';
  const hopOrder = touch ? 'TAP HOP TO JUMP ON!' : 'SPACE TO JUMP ON!';
  card.innerHTML = `
    <div class="push-words"><span class="push-order" data-part="order"></span><span class="push-verdict" data-part="verdict"></span></div>
    <div class="push-row">
      <div class="push-steps" data-part="steps"></div>
      <div class="push-beat"><i class="push-beat-zone"></i><i class="push-beat-hand" data-part="hand"></i></div>
    </div>`;
  const parts = findParts(card);

  function update(push) {
    card.hidden = !push;
    if (!push) return;
    if (parts.steps.childElementCount !== push.totalSteps) {
      const boxes = Array.from({ length: push.totalSteps }, (_, i) => (i === push.totalSteps - 1 ? 'HOP' : i + 1));
      parts.steps.innerHTML = boxes.map((label) => `<span class="push-step">${label}</span>`).join('');
    }
    card.classList.toggle('is-hop', push.isHopStep);
    print(parts.order, push.isHopStep ? hopOrder : pushOrder);
    const verdict = push.autoPush ? 'AUTO PUSH' : push.feedback;
    parts.verdict.hidden = !verdict;
    parts.verdict.dataset.mood = moodOf(verdict);
    print(parts.verdict, verdict);
    [...parts.steps.children].forEach((step, i) => {
      step.classList.toggle('is-done', i < push.step - 1);
      step.classList.toggle('is-now', i === push.step - 1);
    });
    parts.hand.style.left = `${(push.progress * 100).toFixed(1)}%`;
  }

  return { update };
}
