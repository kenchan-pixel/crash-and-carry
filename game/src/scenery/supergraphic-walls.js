// The store's outer wall: one continuous 1970s supergraphic that follows the lap. Parallel stripes run
// along it, sweep round big corners, drop, climb again, and frame a giant half sun on every panel.

import * as THREE from 'three';
import { insideBendNear, outerSideOf, traceAisleEdge } from './aisle-edges.js';
import { createFlyerMaterial, createFlyerMesh } from './flyer-mesh.js';
import { css, paintDisc, paintStripeBundle, paintTexture, paintWord } from './sign-painter.js';

const WALL_HEIGHT = 14.4;
const PANEL_LENGTH = 54;
const WALL_POINTS = 340;
const WALL_WORDS = ['STACKLEBY', 'LAST NIGHT!'];

function paintSupergraphic(wall, word) {
  // 72 px per metre: x is metres along the wall, y is metres above the floor.
  const W = 4096;
  const H = 1024;
  const X = W / PANEL_LENGTH;
  const Y = H / WALL_HEIGHT;
  return paintTexture(W, H, (ctx) => {
    ctx.fillStyle = css(wall.ground);
    ctx.fillRect(0, 0, W, H);

    // Giant half suns sit on the low run of the stripes, one across every panel joint.
    const sunY = H - 5.6 * Y;
    for (const sunX of [0, W]) {
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI + (i / 14) * Math.PI;
        const half = Math.PI / 52;
        ctx.fillStyle = css(wall.sunRay);
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(sunX + Math.cos(a - half) * 7.6 * Y, sunY + Math.sin(a - half) * 7.6 * Y);
        ctx.lineTo(sunX + Math.cos(a + half) * 7.6 * Y, sunY + Math.sin(a + half) * 7.6 * Y);
        ctx.fill();
      }
      paintDisc(ctx, sunX, sunY, 5.2 * Y, wall.ground);
      paintDisc(ctx, sunX, sunY, 4.5 * Y, wall.sun);
    }

    // Lettering taller than a shopper, under the high run of the stripes.
    paintWord(ctx, word, 27 * X, H - 6.1 * Y, 2.5 * Y, wall.lettering, 14.5 * X);

    const high = H - 10.7 * Y;
    const low = H - 5.2 * Y;
    const route = [[-40, low], [18 * X, low], [18 * X, high], [36 * X, high], [36 * X, low], [W + 40, low]];
    paintStripeBundle(ctx, route, 1.02 * Y, 3.1 * Y, wall.stripes);

    ctx.fillStyle = css(wall.skirting);
    ctx.fillRect(0, H - 1.5 * Y, W, 1.5 * Y);
    ctx.fillRect(0, 0, W, 0.5 * Y);
  }, { repeat: true, anisotropy: 16 });
}

export function buildSupergraphicWalls(circuit, theme) {
  const side = outerSideOf(circuit.spline);
  const points = traceAisleEdge(circuit, side, theme.wallOffset, WALL_POINTS).filter(
    // Step back from the tip of tight bends, so no wall corner looms over the aisle.
    (point) => point.clear && insideBendNear(circuit.spline, point.s, side, 15) < 1 / 45
  );
  const lengths = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return Math.hypot(b.x - a.x, b.z - a.z);
  });
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const scale = Math.max(2, Math.round(total / PANEL_LENGTH / 2) * 2) / total;

  const meshes = WALL_WORDS.map(() => createFlyerMesh({ sunLift: 2.2 }));
  let run = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const u0 = run * scale;
    run += lengths[i];
    const u1 = run * scale;
    const [l, r] = side > 0 ? [b, a] : [a, b];
    const cell = side > 0 ? { u0: -u1, u1: -u0, v0: 0, v1: 1 } : { u0, u1, v0: 0, v1: 1 };
    meshes[Math.floor((u0 + u1) / 2) % WALL_WORDS.length].quad([l.x, 0, l.z], [r.x, 0, r.z], [r.x, WALL_HEIGHT, r.z], [l.x, WALL_HEIGHT, l.z], 0xffffff, cell);
  });
  const group = new THREE.Group();
  WALL_WORDS.forEach((word, i) => group.add(meshes[i].toMesh(createFlyerMaterial(paintSupergraphic(theme.wall, word)))));
  return group;
}
