// Flat ink drawings of the seven goods, used on the next-good card, title flyer and album.

import { PALETTE } from './tuning.js';

const { ink, paper, paperLight, orange, mustard, tomato, teal, avocado, wood, gold, frostGlow } = PALETTE;

const DRAWINGS = {
  tv: `
    <path d="M36 6L50 24L70 4" fill="none"/>
    <rect x="8" y="24" width="84" height="62" rx="7" fill="${wood}"/>
    <rect x="16" y="32" width="52" height="46" rx="10" fill="${frostGlow}"/>
    <path d="M26 48Q29 40 40 40" fill="none" stroke="${paper}"/>
    <circle cx="80" cy="41" r="6" fill="${mustard}"/>
    <circle cx="80" cy="57" r="6" fill="${paper}"/>
    <path d="M75 70H85M75 77H85M22 88V95M78 88V95"/>`,
  watermelon: `
    <ellipse cx="50" cy="54" rx="44" ry="38" fill="${avocado}"/>
    <path d="M50 16L43 28L54 40L43 53L54 66L43 79L50 92M27 24L20 36L28 47L18 60L28 72L26 82M73 24L80 36L72 47L82 60L72 72L74 82" fill="none" stroke-width="7"/>
    <path d="M50 16Q50 6 60 5" fill="none" stroke-width="6"/>`,
  soda: `
    <path d="M18 44V24L22 8H32L36 24V44M41 44V24L45 8H55L59 24V44M64 44V24L68 8H78L82 24V44" fill="${wood}"/>
    <path d="M21 7H33M44 7H56M67 7H79" stroke="${mustard}" stroke-width="6"/>
    <rect x="8" y="42" width="84" height="50" fill="${tomato}"/>
    <rect x="10" y="58" width="80" height="20" fill="${paper}" stroke-width="3"/>
    <path d="M18 72L26 64L34 72L42 64L50 72L58 64L66 72L74 64L82 72" fill="none" stroke="${orange}"/>`,
  oil: `
    <rect x="40" y="4" width="20" height="13" fill="${tomato}"/>
    <path d="M40 17H60V26L76 40V94H24V40L40 26Z" fill="${mustard}"/>
    <rect x="25" y="50" width="50" height="32" fill="${paper}" stroke-width="4"/>
    <path d="M50 54Q61 68 50 77Q39 68 50 54Z" fill="${orange}" stroke-width="3"/>
    <path d="M34 42V44" stroke="${paper}"/>`,
  tp: `
    <path d="M18 28V80Q18 94 50 94Q82 94 82 80V28" fill="${paper}"/>
    <path d="M82 40L95 46V90L82 84" fill="${paper}"/>
    <ellipse cx="50" cy="28" rx="32" ry="17" fill="${paper}"/>
    <ellipse cx="50" cy="28" rx="12" ry="6.5" fill="${wood}"/>
    <path d="M22 60Q28 70 50 70Q72 70 78 60" fill="none" stroke="${tomato}" stroke-width="8"/>`,
  turkey: `
    <path d="M70 34L86 18Q83 8 91 7Q96 10 94 15Q99 22 90 25L77 42Z" fill="${paper}"/>
    <path d="M6 64Q6 30 44 27Q88 24 88 60Q88 86 50 88Q8 90 6 64Z" fill="${frostGlow}"/>
    <path d="M34 56Q40 42 58 47Q70 52 60 66Q48 78 38 70Z" fill="${paper}" stroke-width="4"/>
    <path d="M18 50L23 41M20 74L15 68M72 40L78 47M70 78L76 72" stroke="${paper}"/>`,
  flour: `
    <path d="M22 20L16 90Q50 98 84 90L78 20Z" fill="${paper}"/>
    <path d="M18 7H82L78 22H22Z" fill="${paperLight}"/>
    <circle cx="50" cy="57" r="21" fill="${tomato}"/>
    <path d="M50 71V44M50 53L41 46M50 53L59 46M50 63L41 56M50 63L59 56" stroke="${paper}" stroke-width="4"/>`,
};

export function goodsPicture(goodId, golden = false) {
  const halo = golden ? `<circle cx="50" cy="50" r="54" fill="${gold}" stroke="none"/>` : '';
  return `<svg class="goods-picture" viewBox="0 0 100 100" aria-hidden="true"><g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${halo}${DRAWINGS[goodId]}</g></svg>`;
}
