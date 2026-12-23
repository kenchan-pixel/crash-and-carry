// Little printed treasures: perforated stamps for the loyalty card and the goods album. Every stamp is a scrap of
// paper with bites out of its edge, a coloured field, a drawing on it and, once it is used, the ink of a postmark.

import { BOATER } from './stackleby-portrait.js';
import { PALETTE } from './tuning.js';

const { ink, paper, orange, mustard, tomato, teal, avocado, gold, frostGlow, rivalPink } = PALETTE;

const WIDTH = 100;
const HEIGHT = 120;
const BITE = 5; // radius of a perforation hole

// One side of the paper: short straight teeth between round bites.
function biteAlong(length, holes, [stepX, stepY]) {
  const tooth = (length - holes * BITE * 2) / (holes + 1);
  const line = `l${(stepX * tooth).toFixed(2)} ${(stepY * tooth).toFixed(2)}`;
  const bite = `a${BITE} ${BITE} 0 0 0 ${stepX * BITE * 2} ${stepY * BITE * 2}`;
  return `${(line + bite).repeat(holes)}${line}`;
}

const PAPER = `<svg class="stamp-paper" viewBox="-3 -3 ${WIDTH + 6} ${HEIGHT + 6}" aria-hidden="true">
  <path d="M0 0${biteAlong(WIDTH, 5, [1, 0])}${biteAlong(HEIGHT, 6, [0, 1])}${biteAlong(WIDTH, 5, [-1, 0])}${biteAlong(HEIGHT, 6, [0, -1])}Z"/>
  <rect x="11" y="11" width="${WIDTH - 22}" height="${HEIGHT - 22}"/></svg>`;

const POSTMARK = `<svg class="stamp-postmark" viewBox="0 0 120 80" aria-hidden="true">
  <circle cx="38" cy="40" r="33"/><circle cx="38" cy="40" r="23"/><path d="M26 34H50M24 41H52M28 48H48"/>
  <path d="M72 18q8 -7 16 0t16 0t16 0M74 32q8 -7 16 0t16 0t14 0M74 46q8 -7 16 0t16 0t14 0M72 60q8 -7 16 0t16 0t16 0"/></svg>`;

function sunRays(count) {
  const rays = Array.from({ length: count }, (_, i) => {
    const point = (turn) => `${(50 + Math.cos(turn) * 110).toFixed(1)} ${(66 + Math.sin(turn) * 110).toFixed(1)}`;
    const turn = (i / count) * Math.PI * 2;
    return `M50 66L${point(turn)}L${point(turn + Math.PI / count)}Z`;
  });
  return `<path class="stamp-rays" d="${rays.join('')}" fill="${paper}" stroke="none"/>`;
}

// The six pictures of the loyalty card, in the order they are stuck in.
const VIGNETTES = [
  { field: mustard, art: `${sunRays(12)}
    <path d="M8 28H22L32 68H80L90 38H25" fill="${orange}"/><path d="M29 53H85M42 39L46 67M58 39V67M74 39L70 67" fill="none" stroke-width="4"/>
    <circle cx="40" cy="83" r="8" fill="${paper}"/><circle cx="72" cy="83" r="8" fill="${paper}"/>` },
  { field: frostGlow, art: `
    <path d="M4 34A46 46 0 0 0 96 34Z" fill="${avocado}"/><path d="M14 34A36 36 0 0 0 86 34Z" fill="${tomato}"/>
    <path d="M32 44V51M50 42V49M68 44V51M41 57V64M59 57V64" stroke-width="6"/>` },
  { field: tomato, art: `
    <path d="M41 14H59V32Q74 42 74 56V94H26V56Q26 42 41 32Z" fill="${orange}"/><path d="M38 5H62V15H38Z" fill="${gold}"/>
    <path d="M26 58H74V80H26Z" fill="${paper}"/><path d="M33 74L42 64L50 74L58 64L67 74" fill="none"/>
    <circle cx="13" cy="40" r="5" fill="${paper}"/><circle cx="87" cy="26" r="6" fill="${paper}"/><circle cx="86" cy="52" r="4" fill="${paper}"/>` },
  { field: teal, art: `<g transform="translate(-1 22) scale(0.73)" stroke-width="7">${BOATER}</g>` },
  { field: rivalPink, art: `
    <path d="M14 82L5 32L30 51L50 16L70 51L95 32L86 82Z" fill="${gold}"/><path d="M14 70H86" fill="none"/>
    <circle cx="50" cy="13" r="6" fill="${paper}"/><circle cx="50" cy="56" r="6" fill="${tomato}"/><circle cx="30" cy="61" r="4" fill="${paper}"/><circle cx="70" cy="61" r="4" fill="${paper}"/>` },
  { field: orange, art: `
    <path d="M36 62Q8 62 2 22Q14 34 26 33Q18 24 18 16Q32 30 44 34Z" fill="${paper}"/><path d="M64 62Q92 62 98 22Q86 34 74 33Q82 24 82 16Q68 30 56 34Z" fill="${paper}"/>
    <path d="M10 42Q22 50 38 48M90 42Q78 50 62 48" fill="none" stroke-width="4"/>
    <circle cx="50" cy="58" r="27" fill="${ink}"/><circle cx="50" cy="58" r="15" fill="${gold}"/><path d="M50 44V72M36 58H64" stroke-width="4"/>` },
];

const drawing = (art) => `<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`;

// picture: an svg. A stamp not yet earned shows its picture as a pencil outline on the page.
export function printedStamp({ picture, field, label = '', isStuck, isPostmarked = false, className = '' }) {
  return `<span class="stamp ${isStuck ? 'is-stuck' : 'is-empty'} ${className}">
      ${isStuck ? PAPER.replace('<rect', `<rect fill="${field}"`) : PAPER}
      <span class="stamp-art">${picture}</span>${label && `<b>${label}</b>`}${isStuck && isPostmarked ? POSTMARK : ''}</span>`;
}

export function loyaltyStamp(place, isStuck, className) {
  const { field, art } = VIGNETTES[place % VIGNETTES.length];
  return printedStamp({ picture: drawing(art), field, isStuck, isPostmarked: true, className });
}

export const ALBUM_FIELDS = { got: teal, gold, used: tomato };
