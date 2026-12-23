// The coach card of the FIRST DAY: MR STACKLEBY says one order, the key to press is drawn large and presses
// itself, and a done order gets its stamp with a bang.

import { play } from './card-motion.js';
import { findParts, print } from './price-lettering.js';
import { stacklebyPortrait } from './stackleby-portrait.js';

// What stands on the pads and cards of a touch screen
const PAD_NAMES = { left: '◀', right: '▶', drive: 'PUSH', drift: 'DRIFT', boost: 'BOOST', throw: 'THROW', swap: 'GOODS CARD' };
const CONTROLS_USED = ['left', 'right', 'drive', 'drift', 'boost', 'throw', 'swap'];

const STAMP_WORDS = { done: 'DONE!', missed: 'NEXT TIME' };

export function createCoachCard(card, { touch, keyFor }) {
  card.innerHTML = `
    <div class="coach-head"><b>FIRST DAY</b><span class="coach-pips" data-part="pips"></span></div>
    <div class="coach-body">
      <div class="coach-face">${stacklebyPortrait()}</div>
      <div class="coach-words">
        <b class="coach-title"><span data-part="title"></span><i data-part="count"></i></b>
        <div class="coach-keys" data-part="keys"></div>
        <p class="coach-say" data-part="say"></p>
      </div>
      <span class="coach-stamp" data-part="stamp" hidden></span>
    </div>
    ${touch ? '' : '<div class="coach-skip"><span class="key-cap">ESC</span> SKIP THE TRAINING</div>'}`;
  const parts = findParts(card);
  let shownOrder = null;
  let shownStamp = null;

  const nameOf = touch ? (control) => PAD_NAMES[control] : keyFor;
  const names = () => ({ touch, ...Object.fromEntries(CONTROLS_USED.map((control) => [control, nameOf(control)])) });

  // A thumb has nothing to press for DRIVE once the cart rolls
  const keysOf = ({ id, keys }) => (touch && id !== 'push' ? keys.filter((control) => control !== 'drive') : keys);

  function openOrder(order) {
    shownOrder = order;
    print(parts.title, order.title);
    parts.keys.replaceChildren(...keysOf(order).map((control) => {
      const cap = document.createElement('kbd');
      cap.className = order.isHeld ? 'is-held' : '';
      cap.textContent = nameOf(control);
      return cap;
    }));
    card.closest('.ui-layer').dataset.order = order.id; // first-day.css points at the card in question
    play(parts.title, [{ translate: '3rem 0', opacity: 0 }, { translate: 0, opacity: 1 }], 220);
  }

  function showStamp(stamp) {
    if (stamp === shownStamp) return;
    shownStamp = stamp;
    parts.stamp.hidden = !stamp;
    if (!stamp) return;
    print(parts.stamp, STAMP_WORDS[stamp]);
    parts.stamp.dataset.mark = stamp;
    play(parts.stamp, [{ scale: 2.4, opacity: 0 }, { scale: 0.92, opacity: 1, offset: 0.6 }, { scale: 1 }], 240, 'ease-in');
    play(card, [{ translate: 0 }, { translate: 0, offset: 0.55 }, { translate: '0.4rem 0.5rem' }, { translate: 0 }], 300);
  }

  function showPips({ marks, index, total }) {
    if (parts.pips.childElementCount !== total) parts.pips.innerHTML = '<i></i>'.repeat(total);
    [...parts.pips.children].forEach((pip, i) => {
      pip.className = marks[i] ? `is-${marks[i]}` : i === index ? 'is-now' : '';
    });
  }

  function update(firstDay) {
    const { order, stamp, count, needsGoods, isStuck } = firstDay;
    if (order !== shownOrder) openOrder(order);
    print(parts.say, needsGoods ? 'FIRST GRAB SOMETHING FOR YOUR CART.' : (isStuck ? order.plain : order.say)(names()));
    card.classList.toggle('is-stuck', isStuck);
    print(parts.count, count ? `${count[0]}/${count[1]}` : '');
    showPips(firstDay);
    showStamp(stamp);
  }

  return { update };
}
