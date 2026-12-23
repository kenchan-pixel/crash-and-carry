// Announcements over the race: event notices, the card over the countdown and first-race tips.

import { findParts, print } from './price-lettering.js';
import { PALETTE } from './tuning.js';

const NOTICE_SEC = 1.3; // of the race, so a notice waits behind the pause menu
const NEEDS_WHITE_LETTERS = new Set([PALETTE.tomato, PALETTE.teal, PALETTE.orange, PALETTE.avocado]);

export function createStoreNotices(layer) {
  layer.innerHTML = `
    <div class="store-notice paper-card torn-bottom" data-part="notice" role="status" hidden>
      <div class="notice-title" data-part="title"></div><div class="notice-sub" data-part="sub"></div>
    </div>
    <div class="doors-countdown paper-card" data-part="countdown" hidden></div>
    <div class="first-tip paper-card" data-part="tip" hidden></div>`;
  const parts = findParts(layer);
  let secLeft = 0;
  let isMajor = false;

  function clear() {
    parts.notice.hidden = true;
  }

  // A minor notice, such as a good picked up, waits its turn: it never wipes out the news of a hit.
  function announce(title, sub = '', color = PALETTE.orange, { minor = false } = {}) {
    if (minor && isMajor && !parts.notice.hidden && secLeft > 0.3) return;
    isMajor = !minor;
    print(parts.title, title);
    print(parts.sub, sub);
    parts.title.style.background = color;
    parts.title.style.color = NEEDS_WHITE_LETTERS.has(color) ? PALETTE.paper : PALETTE.ink;
    parts.sub.hidden = !sub;
    parts.notice.hidden = false;
    secLeft = NOTICE_SEC;
  }

  function update({ countdownText, firstTip, pushPrompt }, dt) {
    if (!parts.notice.hidden && (secLeft -= dt) <= 0) clear();
    parts.countdown.hidden = !countdownText;
    print(parts.countdown, countdownText);
    parts.tip.hidden = !firstTip || Boolean(pushPrompt || countdownText);
    print(parts.tip, firstTip);
  }

  return { announce, clear, update };
}
