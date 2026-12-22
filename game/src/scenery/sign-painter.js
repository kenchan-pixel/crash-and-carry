// Paints flat 1970s flyer artwork into canvas textures: lettering, starbursts, stripe bundles, sheets of cells.

import * as THREE from 'three';

export const POSTER_FONT = '"Bowlby One", "Barlow Condensed", "Arial Black", sans-serif';

export const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

export function paintTexture(width, height, paint, { repeat = false, anisotropy = 8 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// UV rectangle of a pixel area, pulled in slightly so neighbours never bleed through the mipmaps.
export function cellOf(sheetW, sheetH, x, y, w, h, inset = 3) {
  return {
    u0: (x + inset) / sheetW,
    u1: (x + w - inset) / sheetW,
    v0: 1 - (y + h - inset) / sheetH,
    v1: 1 - (y + inset) / sheetH,
  };
}

export function paintWord(ctx, text, x, y, size, hex, maxWidth) {
  ctx.fillStyle = css(hex);
  ctx.font = `900 ${size}px ${POSTER_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + size * 0.05, maxWidth);
}

export function paintDisc(ctx, x, y, radius, hex) {
  ctx.fillStyle = css(hex);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function paintBurst(ctx, x, y, outer, inner, points, hex) {
  ctx.fillStyle = css(hex);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

// Parallel stripes that run along a right-angled route and sweep round every corner together.
export function paintStripeBundle(ctx, route, stripeWidth, bendRadius, hexes) {
  ctx.lineWidth = stripeWidth + 1;
  hexes.forEach((hex, k) => {
    const shift = (k - (hexes.length - 1) / 2) * stripeWidth;
    const legs = route.slice(1).map((p, i) => [Math.sign(p[0] - route[i][0]), Math.sign(p[1] - route[i][1])]);
    const moved = route.map((p, i) => {
      const before = legs[i - 1] ?? legs[i];
      const after = legs[i] ?? legs[i - 1];
      const nx = i > 0 && i < legs.length ? -before[1] - after[1] : -before[1];
      const ny = i > 0 && i < legs.length ? before[0] + after[0] : before[0];
      return [p[0] + nx * shift, p[1] + ny * shift];
    });
    ctx.strokeStyle = css(hex);
    ctx.beginPath();
    ctx.moveTo(moved[0][0], moved[0][1]);
    for (let i = 1; i < moved.length - 1; i++) {
      const turn = legs[i - 1][0] * legs[i][1] - legs[i - 1][1] * legs[i][0];
      ctx.arcTo(moved[i][0], moved[i][1], moved[i + 1][0], moved[i + 1][1], Math.max(1, bendRadius - turn * shift));
    }
    ctx.lineTo(moved[moved.length - 1][0], moved[moved.length - 1][1]);
    ctx.stroke();
  });
}
