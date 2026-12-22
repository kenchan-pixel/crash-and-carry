// Eight shoppers in 1970s Saturday clothes: striped knitwear, wing collars, flares, trainers and gloves.
// Every part is modelled around the joint it hangs on (see SHOPPER_JOINTS in shopper-animation.js).

import { HEX } from './tuning.js';
import { ball, painted, roundedBox, tube } from './toy-shapes.js';
import { buildHat } from './shopper-hats.js';
import { buildHead } from './shopper-faces.js';

const WARDROBE = {
  kit: { shirtHex: HEX.orange, bandHexes: [HEX.paper, HEX.tomato], flaresHex: HEX.rivalNavy, skinHex: HEX.floorB, hairHex: HEX.wood, hair: 'shag', scarfHex: HEX.tomato },
  nan: { shirtHex: HEX.rivalPurple, bandHexes: [HEX.mustard], flaresHex: HEX.rivalPink, skinHex: HEX.paperLight, hairHex: HEX.rivalCream, hair: 'bun', extra: 'spectacles' },
  olga: { shirtHex: HEX.rivalNavy, bandHexes: [HEX.paper, HEX.paper], flaresHex: HEX.wood, skinHex: HEX.paperLight, hairHex: HEX.mustard, hair: 'plaits', scarfHex: HEX.tomato },
  theo: { shirtHex: HEX.mustard, bandHexes: [HEX.tomato, HEX.teal], flaresHex: HEX.teal, skinHex: HEX.wood, hairHex: HEX.ink, hair: 'crop', extra: 'moustache' },
  gus: { shirtHex: HEX.rivalSage, bandHexes: [HEX.paper], flaresHex: HEX.wood, skinHex: HEX.floorB, hairHex: HEX.orangeMuted, hair: 'crop', extra: 'beard' },
  ines: { shirtHex: HEX.paper, bandHexes: [HEX.rivalNavy, HEX.rivalNavy, HEX.rivalNavy], flaresHex: HEX.tomato, skinHex: HEX.paperLight, hairHex: HEX.ink, hair: 'bob', extra: 'lipstick' },
  twins: { shirtHex: HEX.rivalPink, bandHexes: [HEX.paper], flaresHex: HEX.mustard, skinHex: HEX.floorB, hairHex: HEX.wood, hair: 'plaits', seats: [-0.42, 0.42] },
  dash: { shirtHex: HEX.tomato, bandHexes: [HEX.paper], flaresHex: HEX.paper, skinHex: HEX.floorB, hairHex: HEX.ink, hair: 'crop', extra: 'goggles' },
  stackleby: { shirtHex: HEX.ink, bandHexes: [HEX.tomato], flaresHex: HEX.ink, skinHex: HEX.paperLight, hairHex: HEX.ink, hair: 'crop', extra: 'moustache' },
};

const GLOVE_HEXES = [HEX.paper, HEX.teal, HEX.wood, HEX.mustard];
const TRAINER_HEXES = [HEX.paper, HEX.teal, HEX.mustard, HEX.tomato];

function buildTorso({ shirtHex, bandHexes, scarfHex }, collarHex) {
  const bone = 'torso';
  const parts = [
    painted(roundedBox(0.66, 0.64, 0.46, 0.17, 2), shirtHex, [0, 0.3, 0], { bone }),
    painted(roundedBox(0.68, 0.12, 0.48, 0.05), HEX.ink, [0, 0.03, 0], { bone, ink: 0.4 }),
    painted(roundedBox(0.16, 0.13, 0.08, 0.03), HEX.gold, [0, 0.03, 0.23], { bone, ink: 0.4 }),
  ];
  bandHexes.forEach((hex, i) =>
    parts.push(painted(roundedBox(0.68, 0.085, 0.48, 0.04), hex, [0, 0.4 - i * 0.13, 0], { bone, ink: 0.2 }))
  );
  for (const side of [-1, 1]) {
    parts.push(painted(roundedBox(0.3, 0.07, 0.22, 0.03), collarHex, [side * 0.17, 0.59, 0.2], { turn: [0.6, side * 0.3, side * -0.35], bone }));
  }
  if (scarfHex) {
    parts.push(
      painted(tube(0.27, 0.31, 0.18, 12), scarfHex, [0, 0.62, 0], { bone }),
      painted(roundedBox(0.2, 0.09, 0.62, 0.04), scarfHex, [0.12, 0.66, -0.52], { turn: [0.3, 0.25, 0.1], bone }),
      painted(roundedBox(0.2, 0.09, 0.44, 0.04), scarfHex, [-0.1, 0.56, -0.44], { turn: [-0.05, -0.3, -0.1], bone })
    );
  } else {
    parts.push(painted(tube(0.25, 0.3, 0.09, 12), collarHex, [0, 0.62, -0.02], { bone }));
  }
  return parts;
}

function buildArm(bone, { shirtHex, bandHexes }, glovesLevel) {
  const gloveHex = GLOVE_HEXES[glovesLevel];
  return [
    painted(roundedBox(0.22, 0.5, 0.24, 0.1), shirtHex, [0, -0.2, 0], { bone }),
    painted(roundedBox(0.24, 0.08, 0.26, 0.04), bandHexes[0], [0, -0.26, 0], { bone, ink: 0.2 }),
    painted(roundedBox(0.25, 0.1, 0.27, 0.04), glovesLevel > 1 ? HEX.paper : gloveHex, [0, -0.45, 0], { bone }),
    painted(ball(0.16, 9), gloveHex, [0, -0.58, 0.01], { bone }),
    painted(ball(0.07, 6), gloveHex, [0, -0.52, 0.15], { bone, ink: 0.6 }),
  ];
}

function buildLeg(bone, { flaresHex }, sneakersLevel) {
  const trainerHex = TRAINER_HEXES[sneakersLevel];
  return [
    painted(tube(0.14, 0.23, 0.52, 9), flaresHex, [0, -0.24, 0], { bone }),
    painted(roundedBox(0.27, 0.2, 0.48, 0.09), trainerHex, [0, -0.56, 0.09], { bone }),
    painted(roundedBox(0.3, 0.08, 0.52, 0.03), sneakersLevel === 0 ? HEX.tomato : HEX.paper, [0, -0.65, 0.09], { bone }),
    painted(roundedBox(0.29, 0.07, 0.12, 0.03), sneakersLevel === 0 ? HEX.tomato : HEX.ink, [0, -0.54, 0.1], { bone, ink: 0 }),
  ];
}

const shifted = (parts, bone, x, shrink) =>
  parts.map((part) => ({ ...part, bone: part.bone ?? bone, geo: part.geo.scale(shrink, shrink, shrink).translate(x, 0, 0) }));

export function buildShopper({ id, hatStyle, hatHex }, { glovesLevel, sneakersLevel }) {
  const outfit = WARDROBE[id];
  const seats = outfit.seats ?? [0];
  const shrink = seats.length > 1 ? 0.86 : 1;
  return [
    ...seats.flatMap((x) => [
      ...shifted(buildTorso(outfit, id === 'kit' ? HEX.mustard : HEX.paper), 'torso', x, shrink),
      ...shifted([...buildHead(outfit), ...buildHat(hatStyle, hatHex)], 'head', x, shrink),
    ]),
    ...buildArm('leftArm', outfit, glovesLevel),
    ...buildArm('rightArm', outfit, glovesLevel),
    ...buildLeg('leftLeg', outfit, sneakersLevel),
    ...buildLeg('rightLeg', outfit, sneakersLevel),
  ];
}
