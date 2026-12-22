// Tapered comic motion lines: around a boosting cart and behind anything thrown down the aisle.

import * as THREE from 'three';

export function createSpeedStreaks(capacity) {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial(), capacity);
  mesh.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const ink = new THREE.Color();
  mesh.setColorAt(0, ink);
  let count = 0;

  return {
    mesh,
    clear() {
      count = 0;
    },
    // `side` and `ahead` are metres from (x, z) as seen by something travelling along `heading`.
    draw({ x, z, heading }, side, height, ahead, length, thickness, hex) {
      if (count >= capacity) return;
      const sin = Math.sin(heading);
      const cos = Math.cos(heading);
      matrix.set(
        cos * thickness, 0, sin * length, x + cos * side + sin * ahead,
        0, thickness, 0, height,
        -sin * thickness, 0, cos * length, z - sin * side + cos * ahead,
        0, 0, 0, 1
      );
      mesh.setMatrixAt(count, matrix);
      mesh.setColorAt(count, ink.setHex(hex));
      count += 1;
    },
    print() {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
  };
}
