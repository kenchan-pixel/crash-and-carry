// A strip of printed floor that follows the lap between two distances: ice patches, belts, the red carpet.

import * as THREE from 'three';

const PIECE_LENGTH = 1.2;

// `outline(t, halfWidth)` gives the strip's middle and half width at t = 0 (start) to 1 (end).
export function buildZoneRibbon(spline, startS, endS, { y, outline, repeatLength, material }) {
  const span = spline.wrapS(endS - startS);
  const pieces = Math.max(8, Math.ceil(span / PIECE_LENGTH));
  const positions = [];
  const normals = [];
  const uvs = [];
  const index = [];
  for (let i = 0; i <= pieces; i++) {
    // Pieces get shorter toward both ends, where rounded outlines curve fastest.
    const t = 0.5 - 0.5 * Math.cos((i / pieces) * Math.PI);
    const f = spline.sampleAtS(startS + t * span);
    const { lateral, half, fullHalf = half } = outline(t, f.halfWidth);
    for (const side of [-1, 1]) {
      const across = lateral + side * half;
      positions.push(f.x + f.rightX * across, y, f.z + f.rightZ * across);
      normals.push(0, 1, 0);
      uvs.push(0.5 + (side * half) / fullHalf / 2, (t * span) / repeatLength);
    }
    if (i < pieces) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  const ribbon = new THREE.Mesh(geo, material);
  ribbon.receiveShadow = true;
  return ribbon;
}
