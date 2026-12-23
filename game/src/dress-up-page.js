// The DRESS UP side of the MY CART card: a row of choices for each kind of style. What is still shut says how it opens.

import { CART_STYLES, isOpen, paintInks, readRecords, shopperOf } from './cart-style.js';
import { flagPicture } from './flag-prints.js';

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

function paintPot({ mainHex, stripeHex }) {
  return `<svg viewBox="0 0 100 68" aria-hidden="true"><rect x="6" y="5" width="88" height="58" rx="12" fill="${css(mainHex)}"/><rect x="38" y="5" width="24" height="58" fill="${css(stripeHex)}"/><rect x="6" y="5" width="88" height="58" rx="12" fill="none" stroke="#3B2117" stroke-width="5"/></svg>`;
}

const PICTURES = {
  paint: (id, { spec }) => paintPot(paintInks(id, spec)),
  flag: (id, { inks }) => flagPicture(id, inks),
};

function choice(kind, option, look) {
  const { id, label, opens } = option;
  const canPick = isOpen(option, look.records);
  return `<button type="button" class="look-choice" data-look="${kind}:${id}" aria-pressed="${look.style[kind] === id}"${canPick ? '' : ' disabled'}>
      ${PICTURES[kind](id, look)}<b>${label}</b>${canPick ? '' : `<span>${opens.ask}</span>`}
    </button>`;
}

export function stylePages(progress) {
  const spec = shopperOf(progress);
  const look = { spec, style: progress.style, inks: paintInks(progress.style.paint, spec), records: readRecords(progress) };
  return Object.entries(CART_STYLES)
    .map(([kind, { label, options }]) => `<section class="look-row" aria-label="${label}"><h3>${label}</h3><div style="--choices:${options.length}">${options.map((option) => choice(kind, option, look)).join('')}</div></section>`)
    .join('');
}
