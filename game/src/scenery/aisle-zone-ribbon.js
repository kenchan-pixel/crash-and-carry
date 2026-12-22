// A strip of printed floor that follows the lap between two distances: ice sheets and conveyor belts.

import * as THREE from 'three';

const PIECE_LENGTH = 1.6;

export function buildZoneRibbon(spline, startS, endS, { y, inset, repeatLength, material }) {
  const span = spline.wrapS(endS - startS);
  const pieces = Math.max(8, Math.ceil(span / PIECE_LENGTH));
  const positions = [];
  const normals = [];
  const uvs = [];
  const index = [];
  for (let i = 0; i <= pieces; i++) {
    const along = (i / pieces) * span;
    const f = spline.sampleAtS(startS + along);
    const half = f.halfWidth - inset;
    for (const side of [-1, 1]) {
      positions.push(f.x + f.rightX * side * half, y, f.z + f.rightZ * side * half);
      normals.push(0, 1, 0);
      uvs.push(side < 0 ? 0 : 1, along / repeatLength);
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
