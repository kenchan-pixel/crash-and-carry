// The tall whip pole at the back of a cart, with the pennant the shopper picked.

import { CLOTH, FLAG_PRINTS } from './flag-prints.js';
import { HEX } from './store-palette.js';
import { ball, flatCutout, painted, wireBetween } from './toy-shapes.js';

const FLAP = 0.5; // the cloth streams a little backwards

// Where the pole stands: clear of what the shopper already has on the back of the cart.
const POLES = {
  gus: { x: 0.84, side: 1 },
  twins: { x: -0.36, side: -1, lift: 1.05 },
};

export function buildFlag(print, { mainHex, stripeHex }, shopperId) {
  if (!FLAG_PRINTS[print]) return [];
  const { x, side, lift = 0 } = POLES[shopperId] ?? { x: -0.82, side: -1 };
  const z = -1.38;
  const hang = { turn: [0, side * FLAP, 0] };
  const at = [x + side * 0.03, 2.7 + lift, z];
  const cut = (shape) => shape.map(([along, up]) => [side * along, up]);
  const inks = { main: mainHex, stripe: stripeHex };
  return [
    painted(wireBetween([x, 0.7, z], [x, 3.1 + lift, z], 0.028, 6), HEX.ink),
    painted(ball(0.09, 8), HEX.mustard, [x, 3.14 + lift, z]),
    painted(flatCutout(cut(CLOTH), 0.06), mainHex, at, hang),
    // Each shape stands a hair prouder than the one it is printed over
    ...FLAG_PRINTS[print].map(({ ink, shape }, i) => painted(flatCutout(cut(shape), 0.09 + i * 0.002), inks[ink] ?? ink, at, { ...hang, ink: 0 })),
  ];
}
