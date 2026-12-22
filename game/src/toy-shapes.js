// Chunky toy building blocks: rounded boxes, balls, tubes and wires that are painted in one ink each
// and merged into a single mesh, together with the direction the brown outline grows in.

import * as THREE from 'three';

const OUTLINE_CORNER_STRETCH = 1.5;
const SMALL_PART_RADIUS = 0.24;

export function roundedBox(width, height, depth, radius = 0.08, steps = 1) {
  const cells = steps * 2 + 1;
  const geo = new THREE.BoxGeometry(1, 1, 1, cells, cells, cells);
  const pos = geo.attributes.position;
  const normal = geo.attributes.normal;
  const half = [width / 2, height / 2, depth / 2];
  const r = Math.min(radius, ...half);
  const dir = new THREE.Vector3();
  const core = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    for (let axis = 0; axis < 3; axis++) {
      const cell = Math.round((pos.getComponent(i, axis) + 0.5) * cells);
      const low = cell <= steps;
      const bend = low ? cell / steps - 1 : (cell - steps - 1) / steps;
      dir.setComponent(axis, Math.tan(bend * Math.PI * 0.25));
      core[axis] = (low ? -1 : 1) * (half[axis] - r);
    }
    dir.normalize();
    pos.setXYZ(i, core[0] + dir.x * r, core[1] + dir.y * r, core[2] + dir.z * r);
    normal.setXYZ(i, dir.x, dir.y, dir.z);
  }
  return geo;
}

// Plain block for small details nobody sees the corners of.
export function block(width, height, depth) {
  return new THREE.BoxGeometry(width, height, depth);
}

export function ball(radius, detail = 12) {
  return new THREE.SphereGeometry(radius, detail, Math.ceil(detail * 0.6));
}

export function dome(radius, detail = 12, openness = 0.5) {
  return new THREE.SphereGeometry(radius, detail, Math.ceil(detail * 0.45), 0, Math.PI * 2, 0, Math.PI * openness);
}

export function tube(topRadius, bottomRadius, height, sides = 10) {
  return new THREE.CylinderGeometry(topRadius, bottomRadius, height, sides);
}

export function pill(radius, length, sides = 8) {
  return new THREE.CapsuleGeometry(radius, length, 2, sides);
}

export function hoop(radius, thickness, sides = 14, arc = Math.PI * 2) {
  return new THREE.TorusGeometry(radius, thickness, 4, sides, arc);
}

export function wireBetween(from, to, radius, sides = 4) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const along = b.clone().sub(a);
  const geo = new THREE.CylinderGeometry(radius, radius, along.length(), sides, 1, true);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  return geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

// Thick tube along a path of points, e.g. the basket rim or a push handle.
export function bentTube(points, radius, { closed = false, segments = 24, sides = 7 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.2);
  return new THREE.TubeGeometry(curve, segments, radius, sides, closed);
}

export function flatCutout(points, thickness) {
  const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false }).translate(0, 0, -thickness / 2);
}

// One painted piece. `ink` scales the outline: 1 = full line, 0 = none (decals lying on a surface).
export function painted(geo, colorHex, at = [0, 0, 0], { turn = [0, 0, 0], size = [1, 1, 1], ink = 1, bone = null } = {}) {
  geo.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...size)
    )
  );
  return { geo, colorHex, ink, bone };
}

const cornerKey = (pos, i) =>
  `${Math.round(pos.getX(i) * 800)},${Math.round(pos.getY(i) * 800)},${Math.round(pos.getZ(i) * 800)}`;

// Corners shared by several faces push out along one common direction, so the outline never cracks.
function writeOutlineDirections(geo, ink, target, offset) {
  const { position, normal } = geo.attributes;
  const corners = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = cornerKey(position, i);
    const n = new THREE.Vector3().fromBufferAttribute(normal, i);
    const faces = corners.get(key) ?? [];
    if (!faces.some((face) => face.dot(n) > 0.99)) faces.push(n);
    corners.set(key, faces);
  }
  const sums = new Map();
  for (const [key, faces] of corners) {
    const sum = faces.reduce((acc, n) => acc.add(n), new THREE.Vector3());
    if (sum.lengthSq() < 1e-6) sum.copy(faces[0]);
    sum.normalize();
    const leanest = Math.min(...faces.map((n) => n.dot(sum)));
    sums.set(key, sum.multiplyScalar(ink * Math.min(OUTLINE_CORNER_STRETCH, 1 / Math.max(0.2, leanest))));
  }
  for (let i = 0; i < position.count; i++) sums.get(cornerKey(position, i)).toArray(target, (offset + i) * 3);
}

// Merges painted parts (and frees them). With `boneNames`, every part follows its own joint of the rig.
export function mergePainted(parts, boneNames = null) {
  // Big shapes first, then small outlined parts, then flat decals: the shadow pass draws only the first
  // group and the outline pass the first two.
  const groups = [[], [], []];
  for (const part of parts) {
    part.geo.computeBoundingSphere();
    groups[part.ink === 0 ? 2 : part.geo.boundingSphere.radius < SMALL_PART_RADIUS ? 1 : 0].push(part);
  }
  const verticesIn = (group) => group.reduce((sum, { geo }) => sum + (geo.index ?? geo.attributes.position).count, 0);
  const shadowCount = verticesIn(groups[0]);
  const inkedCount = shadowCount + verticesIn(groups[1]);
  const flat = groups.flat().map((part) => {
    const geo = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    if (geo !== part.geo) part.geo.dispose();
    return { ...part, geo };
  });
  const total = flat.reduce((sum, part) => sum + part.geo.attributes.position.count, 0);
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  const outlineDir = new Float32Array(total * 3);
  const skinIndex = boneNames ? new Uint16Array(total * 4) : null;
  const skinWeight = boneNames ? new Float32Array(total * 4) : null;
  const paint = new THREE.Color();

  let offset = 0;
  for (const { geo, colorHex, ink, bone } of flat) {
    const count = geo.attributes.position.count;
    position.set(geo.attributes.position.array, offset * 3);
    normal.set(geo.attributes.normal.array, offset * 3);
    writeOutlineDirections(geo, ink, outlineDir, offset);
    paint.setHex(colorHex);
    for (let i = offset; i < offset + count; i++) {
      paint.toArray(color, i * 3);
      if (boneNames) {
        skinIndex[i * 4] = Math.max(0, boneNames.indexOf(bone));
        skinWeight[i * 4] = 1;
      }
    }
    offset += count;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  merged.setAttribute('outlineDir', new THREE.BufferAttribute(outlineDir, 3));
  if (boneNames) {
    merged.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    merged.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  }
  Object.assign(merged.userData, { shadowCount, inkedCount });
  merged.computeBoundingSphere();
  return merged;
}
