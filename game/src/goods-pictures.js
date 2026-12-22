// Flat ink drawings of the eight goods, used on the next-good card, title flyer and album.

import { PALETTE } from './tuning.js';

const { ink, paper, paperLight, orange, mustard, tomato, teal, avocado, wood, gold, frostGlow, frostFloorA, rivalPurple } = PALETTE;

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
    <ellipse cx="50" cy="83" rx="46" ry="10" fill="${mustard}"/>
    <path d="M8 60Q6 30 40 27Q80 24 85 54Q88 82 48 83Q12 84 8 60Z" fill="${frostGlow}"/>
    <path d="M72 38L82 26Q78 16 87 14Q93 16 92 21Q99 25 95 32Q90 35 87 32L80 46Z" fill="${paper}"/>
    <path d="M34 64Q28 44 50 43Q64 43 72 35L82 44Q75 52 73 63Q67 78 51 77Q37 76 34 64Z" fill="${frostFloorA}"/>
    <path d="M18 54Q20 42 32 38" fill="none" stroke="${paper}"/>`,
  flour: `
    <path d="M22 20L16 90Q50 98 84 90L78 20Z" fill="${paper}"/>
    <path d="M18 7H82L78 22H22Z" fill="${paperLight}"/>
    <circle cx="50" cy="57" r="21" fill="${tomato}"/>
    <path d="M50 71V44M50 53L41 46M50 53L59 46M50 63L41 56M50 63L59 56" stroke="${paper}" stroke-width="4"/>`,
  vacuum: `
    <path d="M50 52Q62 44 62 24Q62 7 74 7Q87 7 87 24V80" fill="none" stroke-width="17"/>
    <path d="M50 52Q62 44 62 24Q62 7 74 7Q87 7 87 24V80" fill="none" stroke="${paper}" stroke-width="8"/>
    <path d="M58 36L68 40M59 20L68 23M82 30H92M82 44H92M82 58H92" stroke-width="4"/>
    <path d="M73 78H98V92H73Z" fill="${tomato}"/>
    <path d="M22 34Q22 22 34 22Q46 22 46 34" fill="none"/>
    <ellipse cx="34" cy="59" rx="31" ry="27" fill="${rivalPurple}"/>
    <path d="M4 55Q34 65 64 55V65Q34 75 4 65Z" fill="${mustard}"/>
    <circle cx="16" cy="86" r="8" fill="${ink}"/><circle cx="50" cy="86" r="8" fill="${ink}"/>
    <path d="M15 46Q19 38 28 37" fill="none" stroke="${paper}"/>`,
};

export function goodsPicture(goodId, golden = false) {
  const halo = golden ? `<circle cx="50" cy="50" r="54" fill="${gold}" stroke="none"/>` : '';
  return `<svg class="goods-picture" viewBox="0 0 100 100" aria-hidden="true"><g stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${halo}${DRAWINGS[goodId]}</g></svg>`;
}
