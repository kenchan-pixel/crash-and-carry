// MR STACKLEBY, store manager, as he is printed on every flyer: straw boater, moustache, bow tie.

import { PALETTE } from './tuning.js';

const { ink, paper, paperLight, gold, mustard, tomato, teal, rivalPink } = PALETTE;

export const BOATER = `
  <path d="M34 47L38 20Q70 12 102 20L106 47Z" fill="${gold}"/>
  <path d="M35 45L37 31Q70 24 103 31L105 45Q70 38 35 45Z" fill="${tomato}"/>
  <path d="M8 50Q70 32 132 50Q136 58 128 60Q70 44 12 60Q4 58 8 50Z" fill="${mustard}"/>`;

export function stacklebyPortrait() {
  return `<svg class="stackleby" viewBox="0 0 140 170" aria-hidden="true"><g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M10 170Q12 128 46 122H94Q128 128 130 170Z" fill="${teal}"/>
    <path d="M50 120L70 158L90 120Z" fill="${paper}"/>
    <ellipse cx="27" cy="84" rx="8" ry="11" fill="${paperLight}"/><ellipse cx="113" cy="84" rx="8" ry="11" fill="${paperLight}"/>
    <path d="M30 62Q30 48 70 48Q110 48 110 62V88Q110 126 70 126Q30 126 30 88Z" fill="${paperLight}"/>
    <circle cx="44" cy="97" r="7" fill="${rivalPink}" stroke="none"/><circle cx="96" cy="97" r="7" fill="${rivalPink}" stroke="none"/>
    <path d="M42 68Q50 62 58 68M82 68Q90 62 98 68" fill="none" stroke-width="6"/>
    <ellipse cx="51" cy="79" rx="4.5" ry="6" fill="${ink}" stroke="none"/><ellipse cx="89" cy="79" rx="4.5" ry="6" fill="${ink}" stroke="none"/>
    <path class="stackleby-mouth" d="M58 107Q70 121 82 107Z" fill="${tomato}"/>
    <path d="M70 97Q58 90 48 98Q42 104 34 100Q40 114 54 111Q65 109 70 102Q75 109 86 111Q100 114 106 100Q98 104 92 98Q82 90 70 97Z" fill="${ink}" stroke-width="3"/>
    <circle cx="70" cy="90" r="8.5" fill="${rivalPink}"/>
    <path d="M70 134L46 124V146ZM70 134L94 124V146Z" fill="${tomato}"/><circle cx="70" cy="134" r="6" fill="${tomato}"/>
    ${BOATER}
  </g></svg>`;
}
