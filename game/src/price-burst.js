// The jagged "SPECIAL OFFER" star of a 1970s flyer, as inline SVG with a hard ink shadow.

import { PALETTE } from './tuning.js';

export function priceBurst({ points = 16, depth = 0.2 } = {}) {
  const corners = [];
  for (let i = 0; i < points * 2; i += 1) {
    const angle = (i / points) * Math.PI - Math.PI / 2;
    const radius = i % 2 === 0 ? 47 : 47 * (1 - depth);
    corners.push(`${(50 + Math.cos(angle) * radius).toFixed(1)},${(50 + Math.sin(angle) * radius).toFixed(1)}`);
  }
  const star = corners.join(' ');
  return `<svg class="price-burst" viewBox="0 0 100 100" aria-hidden="true" stroke="${PALETTE.ink}" stroke-width="2.6" stroke-linejoin="round">
    <polygon points="${star}" transform="translate(3 3)" fill="${PALETTE.ink}"/>
    <polygon points="${star}" class="burst-star"/>
  </svg>`;
}
