// Is a melon or a turkey that somebody else threw about to run into the shopper? Looks at how the two move past
// each other, so a melon rolling alongside is no news and one coming up from behind is.

const WARNS_SEC = 1.2; // before it is there
const NEAR_MISS = 2.5; // metres; whatever passes further off is let go
const AHEAD_RAD = 0.6; // each side of the nose
const BEHIND_RAD = 2.2;

// `from` is where it comes from as an angle off the nose: 0 straight ahead, + to the right, half a turn behind.
function edgeOf(from) {
  const off = Math.abs(from);
  if (off < AHEAD_RAD) return 'ahead';
  const side = from < 0 ? 'left' : 'right';
  return off > BEHIND_RAD ? `behind-${side}` : side;
}

function approach(good, { x, z, heading, speed }) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const [dx, dz] = [good.x - x, good.z - z];
  const [vx, vz] = [good.vx - sin * speed, good.vz - cos * speed];
  const closing = -(dx * vx + dz * vz);
  const sec = closing / Math.max(1e-6, vx * vx + vz * vz);
  const missesBy = Math.hypot(dx + vx * sec, dz + vz * sec);
  return { sec, missesBy, from: Math.atan2(dz * sin - dx * cos, dx * sin + dz * cos) };
}

// The one that arrives first, or null: { uid, kind, sec, from, edge }.
export function findIncoming({ player, itemWorld }) {
  if (player.finished || player.spinTimer > 0) return null;
  let first = null;
  for (const good of itemWorld.projectiles) {
    if (good.ownerId === player.id || good.hitIds?.has(player.id)) continue;
    const { sec, missesBy, from } = approach(good, player);
    const canHit = sec > 0 && sec <= WARNS_SEC && sec > player.invulnTimer && missesBy <= NEAR_MISS;
    if (canHit && !(first?.sec <= sec)) first = { uid: good.uid, kind: good.kind, sec, from, edge: edgeOf(from) };
  }
  return first;
}
