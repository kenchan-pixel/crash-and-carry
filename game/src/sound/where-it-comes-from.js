// The shopper's ears ride in the player's cart: how loud something in the aisles is, and on which side.

const HALF_LOUD_AT = 9;
const OUT_OF_EARSHOT = 48;
const WIDEST_PAN = 0.85;

export function heardFrom(source, listener) {
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const distance = Math.hypot(dx, dz);
  if (distance > OUT_OF_EARSHOT) return { pan: 0, loudness: 0 };
  const toTheRight = -dx * Math.cos(listener.heading) + dz * Math.sin(listener.heading);
  // Right beside the cart the sound sits in the middle, a few metres off it swings to its side
  const pan = (toTheRight / Math.max(4, distance)) * WIDEST_PAN;
  const fade = 1 - distance / OUT_OF_EARSHOT;
  return { pan, loudness: fade / (1 + (distance / HALF_LOUD_AT) ** 2) };
}
