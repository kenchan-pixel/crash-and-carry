// The view into the garage: the cart on its turntable, large, in the part of the screen the MY CART card leaves free.

const CARD_SHARE = 0.58; // of the screen's width; the same as in styles/my-cart.css
const ROOM_WIDTH = 5.6; // metres of store that must fit beside the card: a cart turning, with its flag out
const ROOM_HEIGHT = 5.2;
const FOV = 36;
const EYE_HEIGHT = 3.0;
const LOOK_HEIGHT = 1.45;
const ASIDE = 0.3; // radians off the straight, so that the aisle runs away behind the cart

// The turntable stands at the front of the starting grid, on open floor in every department.
export function garageSpot(circuit) {
  const { x, z, heading } = circuit.gridSlots[0];
  return { x, z, heading };
}

// Fills in where the camera stands and looks. Returns the field of view.
export function aimIntoGarage(position, look, circuit, aspect) {
  const { x, z, heading } = garageSpot(circuit);
  const halfHeight = Math.tan((FOV * Math.PI) / 360);
  const halfWidth = halfHeight * aspect;
  const distance = Math.max(ROOM_WIDTH / (2 * halfWidth * (1 - CARD_SHARE)), ROOM_HEIGHT / (2 * halfHeight));
  const [outX, outZ] = [Math.sin(heading + ASIDE), Math.cos(heading + ASIDE)];
  // Looking back at the grid, the right of the picture is (outZ, -outX): look left of the cart to seat it right.
  const left = CARD_SHARE * distance * halfWidth;
  position.set(x + outX * distance, EYE_HEIGHT, z + outZ * distance);
  look.set(x - outZ * left, LOOK_HEIGHT, z + outX * left);
  return FOV;
}
