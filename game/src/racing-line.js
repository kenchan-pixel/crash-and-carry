// The fast way round a circuit: a line that swings wide, cuts the inside of every bend and leaves wide again,
// worked out once per circuit from the shape of its aisle. Drivers read their aim and the bends ahead from it.

const STEP_METRES = 8;
const ROUNDS = 1500;
const SHELF_MARGIN = 2.3; // metres between the line and the shelves
const LOOK_EVERY = 4;

const lines = new WeakMap();

const wrapAngle = (rad) => Math.atan2(Math.sin(rad), Math.cos(rad));

// Bends a loop of points as little as possible while each may only slide across the aisle.
function relax(posts) {
  const n = posts.length;
  const at = posts.map(({ x, z }) => ({ x, z }));
  const side = new Array(n).fill(0);
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [at[(i + n - 2) % n], at[(i + n - 1) % n], at[(i + 1) % n], at[(i + 2) % n]];
      const post = posts[i];
      const smoothX = (4 * (b.x + c.x) - a.x - d.x) / 6;
      const smoothZ = (4 * (b.z + c.z) - a.z - d.z) / 6;
      const wanted = (smoothX - post.x) * post.rightX + (smoothZ - post.z) * post.rightZ;
      const reach = post.halfWidth - SHELF_MARGIN;
      side[i] = Math.max(-reach, Math.min(reach, wanted));
      at[i].x = post.x + post.rightX * side[i];
      at[i].z = post.z + post.rightZ * side[i];
    }
  }
  return { at, side };
}

export function racingLineOf(spline) {
  if (lines.has(spline)) return lines.get(spline);
  const count = Math.round(spline.totalLength / STEP_METRES);
  const step = spline.totalLength / count;
  const { at, side } = relax(Array.from({ length: count }, (_, i) => spline.sampleAtS(i * step)));

  // Heading change per metre of lap at every post, + to the right.
  const sharp = at.map((p, i) => {
    const [a, b] = [at[(i + count - 1) % count], at[(i + 1) % count]];
    const turn = wrapAngle(Math.atan2(b.x - p.x, b.z - p.z) - Math.atan2(p.x - a.x, p.z - a.z));
    const length = (Math.hypot(b.x - p.x, b.z - p.z) + Math.hypot(p.x - a.x, p.z - a.z)) / 2;
    return -turn / Math.max(1, length);
  });
  // A cart cuts the very point of a corner, so each post counts together with its neighbours.
  const bend = sharp.map((own, i) => (sharp[(i + count - 1) % count] + own * 2 + sharp[(i + 1) % count]) / 4);

  function read(list, s) {
    const place = spline.wrapS(s) / step;
    const i = Math.floor(place) % count;
    return list[i] + (list[(i + 1) % count] - list[i]) * (place - Math.floor(place));
  }

  const line = {
    // Metres right of the middle of the aisle.
    sideAt: (s) => read(side, s),
    bendAt: (s) => read(bend, s),
    // How far the line turns between two places ahead, in radians, + to the right.
    turnBetween(s, from, to) {
      let turn = 0;
      for (let ahead = from; ahead < to; ahead += LOOK_EVERY) turn += read(bend, s + ahead) * LOOK_EVERY;
      return turn;
    },
    // The fastest a cart may go here and still make every bend ahead: speedFor(bend) answers one bend, and
    // `slowing` is how hard the cart can slow down on the way there.
    topSpeedInto(s, speedFor, slowing, reach = 56) {
      let top = Infinity;
      for (let ahead = 0; ahead < reach; ahead += LOOK_EVERY) {
        top = Math.min(top, Math.sqrt(speedFor(Math.abs(read(bend, s + ahead))) ** 2 + 2 * slowing * ahead));
      }
      return top;
    },
  };
  lines.set(spline, line);
  return line;
}
