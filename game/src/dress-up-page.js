// The DRESS UP side of the MY CART card: a row of choices for each kind of style. What is still shut says how it opens.

import { ALBUM_PRIZES, listPrizes } from './album-prizes.js';
import { CART_STYLES, CHROME_INKS, isOpen, paintInks, readRecords, shopperOf } from './cart-style.js';
import { flagPicture } from './flag-prints.js';

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

function paintPot({ mainHex, stripeHex }) {
  return `<svg viewBox="0 0 100 68" aria-hidden="true"><rect x="6" y="5" width="88" height="58" rx="12" fill="${css(mainHex)}"/><rect x="38" y="5" width="24" height="58" fill="${css(stripeHex)}"/><rect x="6" y="5" width="88" height="58" rx="12" fill="none" stroke="#3B2117" stroke-width="5"/></svg>`;
}

const ORNAMENT_DRAWINGS = {
  none: '<path d="M22 50H78" fill="none" stroke-dasharray="1 9"/>',
  pineapple: '<path d="M50 24L34 6L46 14L50 3L54 14L66 6Z" fill="#7C9234"/><ellipse cx="50" cy="43" rx="17" ry="21" fill="#F6B52E"/><path d="M36 33L62 57M34 46L52 62M64 33L38 57M66 46L48 62" stroke-width="3"/>',
  toaster: '<path d="M32 30V9H47V30M53 30V9H68V30" fill="#F6B52E"/><rect x="20" y="26" width="60" height="36" rx="9" fill="#D0E6F2"/><path d="M22 49H78" stroke="#D9322B" stroke-width="7"/><path d="M80 38H89"/>',
  duck: '<path d="M18 36Q28 44 42 38Q34 8 56 7Q74 8 69 27Q84 38 72 54Q60 65 38 62Q18 57 18 36Z" fill="#FFC61A"/><path d="M71 16L88 20L71 25Z" fill="#F2671F"/><path d="M60 17V18"/>',
  gnome: '<path d="M34 64L38 42H62L66 64Z" fill="#1C8C84"/><path d="M36 32Q50 72 64 32Z" fill="#FFF3DC"/><path d="M31 32L52 3L69 32Z" fill="#D9322B"/><circle cx="50" cy="37" r="4" fill="#D95D7E"/>',
  horns: '<path d="M38 40Q8 42 8 8Q18 24 42 24ZM62 40Q92 42 92 8Q82 24 58 24Z" fill="#FFF3DC"/><rect x="36" y="22" width="28" height="24" rx="8" fill="#7A4527"/><circle cx="50" cy="52" r="8" fill="none" stroke="#FFC61A"/>',
};

const ornamentPicture = (id) => `<svg viewBox="0 0 100 68" aria-hidden="true"><g stroke="#3B2117" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">${ORNAMENT_DRAWINGS[id]}</g></svg>`;

const PICTURES = {
  paint: (id, { spec }) => paintPot(paintInks(id, spec)),
  flag: (id, { inks }) => flagPicture(id, inks),
  ornament: ornamentPicture,
};

// Chrome is won in the album and lies over the paint, so it stands with the paints and is taken off by picking one.
function chromeChoice({ isWon, inUse }) {
  const { id, at } = ALBUM_PRIZES.find((prize) => prize.id === 'chromePaint');
  return `<button type="button" class="look-choice" data-prize="${id}" aria-pressed="${inUse}"${isWon ? '' : ' disabled'}>
      ${paintPot(CHROME_INKS)}<b>CHROME</b>${isWon ? '' : `<span>${at} ALBUM STAMPS</span>`}
    </button>`;
}

function choice(kind, option, look) {
  const { id, label, opens } = option;
  const canPick = isOpen(option, look.records);
  return `<button type="button" class="look-choice" data-look="${kind}:${id}" aria-pressed="${look.style[kind] === id && !(kind === 'paint' && look.chrome.inUse)}"${canPick ? '' : ' disabled'}>
      ${PICTURES[kind](id, look)}<b>${label}</b>${canPick ? '' : `<span>${opens.ask}</span>`}
    </button>`;
}

export function stylePages(progress) {
  const spec = shopperOf(progress);
  const look = { spec, style: progress.style, inks: paintInks(progress.style.paint, spec), records: readRecords(progress), chrome: listPrizes(progress).find(({ id }) => id === 'chromePaint') };
  return Object.entries(CART_STYLES).map(([kind, { label, options }]) => {
    const choices = options.map((option) => choice(kind, option, look));
    if (kind === 'paint') choices.push(chromeChoice(look.chrome));
    return `<section class="look-row" aria-label="${label}"><h3>${label}</h3><div style="--choices:${choices.length}">${choices.join('')}</div></section>`;
  }).join('');
}
