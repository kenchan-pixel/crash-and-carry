// Art direction per department: which inks go on floors, kerbs, shelves, walls and signs, and the sign copy.

import { HEX } from '../tuning.js';

// Shelf section: [gondola ink, label colourway, second colourway, header word, goods kinds from the bottom board up]
const WARM_SECTIONS = [
  [HEX.orange, 'mustard', 'orange', 'CEREAL', ['detergent', 'cereal', 'cereal', 'tin']],
  [HEX.tomato, 'tomato', 'mustard', 'SOUPS', ['tin', 'jar', 'tin', 'cereal']],
  [HEX.mustard, 'orange', 'tomato', 'BREAD', ['bread', 'cereal', 'bread', 'jar']],
  [HEX.orangeMuted, 'mustard', 'teal', 'SNACKS', ['cereal', 'cereal', 'jar', 'tin']],
];
const COOL_SECTIONS = [
  [HEX.teal, 'orange', 'mustard', 'JUICE', ['detergent', 'bottle', 'jar', 'cereal']],
  [HEX.avocado, 'tomato', 'avocado', 'MELONS', ['melon', 'jar', 'tin', 'melon']],
  [HEX.teal, 'mustard', 'tomato', 'SOAP', ['detergent', 'detergent', 'bottle', 'tin']],
  [HEX.teal, 'avocado', 'orange', 'PICKLES', ['jar', 'tin', 'jar', 'cereal']],
];

const FRESH_HALL_THEME = {
  floorTiles: [HEX.floorA, HEX.floorB],
  hallFloor: HEX.avocado,
  edgeLine: HEX.tomato,
  kerb: [HEX.teal, HEX.paper],
  shelves: { left: WARM_SECTIONS, right: COOL_SECTIONS },
  wall: { ground: HEX.paperLight, stripes: [HEX.mustard, HEX.orange, HEX.tomato, HEX.wood], sun: HEX.tomato, sunRay: HEX.orange, skirting: HEX.teal, lettering: HEX.tomato },
  wallOffset: 4.6,
  ceiling: HEX.paper,
  skylight: HEX.paperLight,
  truss: HEX.orangeMuted,
  lampGlow: HEX.gold,
  lampCap: HEX.teal,
  bunting: [HEX.tomato, HEX.mustard, HEX.teal, HEX.paper],
  banners: [
    ['FRESH HALL', 0.07, HEX.orange],
    ['DAIRY', 0.19, HEX.teal],
    ['PRODUCE', 0.3, HEX.avocado],
    ['JUICE', 0.44, HEX.tomato],
    ['BAKERY', 0.59, HEX.mustard],
    ['FLOWERS', 0.76, HEX.rivalPink],
  ],
};

const cornerBanners = (corners, inks) => corners.slice(0, 6).map((c, i) => [c.name, c.sFrac, inks[i % inks.length]]);

const FROZEN_VAULT_THEME = {
  ...FRESH_HALL_THEME,
  floorTiles: [HEX.frostFloorA, HEX.frostFloorB],
  hallFloor: HEX.rivalNavy,
  edgeLine: HEX.teal,
  kerb: [HEX.rivalNavy, HEX.paper],
  shelves: {
    left: [
      [HEX.rivalNavy, 'teal', 'orange', 'JUICE', ['detergent', 'cereal', 'bottle', 'cereal']],
      [HEX.teal, 'mustard', 'teal', 'SOUPS', ['tin', 'jar', 'tin', 'cereal']],
      [HEX.frostGlow, 'tomato', 'teal', 'SNACKS', ['cereal', 'cereal', 'jar', 'tin']],
    ],
    right: [
      [HEX.teal, 'orange', 'mustard', 'JUICE', ['detergent', 'bottle', 'jar', 'cereal']],
      [HEX.rivalNavy, 'teal', 'tomato', 'PICKLES', ['jar', 'tin', 'jar', 'cereal']],
      [HEX.teal, 'mustard', 'teal', 'SOAP', ['detergent', 'detergent', 'bottle', 'tin']],
    ],
  },
  wall: { ground: HEX.frostFloorA, stripes: [HEX.frostGlow, HEX.teal, HEX.rivalNavy, HEX.mustard], sun: HEX.rivalNavy, sunRay: HEX.teal, skirting: HEX.rivalNavy, lettering: HEX.teal },
  ceiling: HEX.frostFloorA,
  skylight: HEX.frostGlow,
  truss: HEX.teal,
  lampGlow: HEX.paper,
  lampCap: HEX.rivalNavy,
  bunting: [HEX.rivalNavy, HEX.paper, HEX.frostGlow, HEX.mustard],
  bannerInks: [HEX.teal, HEX.rivalNavy, HEX.tomato],
};

const LOADING_BAY_THEME = {
  ...FRESH_HALL_THEME,
  floorTiles: [HEX.bayFloorA, HEX.bayFloorB],
  hallFloor: HEX.rivalSage,
  edgeLine: HEX.mustard,
  kerb: [HEX.ink, HEX.mustard],
  // Every other section on the outer side stands open so the pallets and roller doors show.
  shelves: { left: [WARM_SECTIONS[0], null, WARM_SECTIONS[1], null], right: COOL_SECTIONS },
  wall: { ground: HEX.bayFloorB, stripes: [HEX.mustard, HEX.ink, HEX.orange, HEX.tomato], sun: HEX.tomato, sunRay: HEX.mustard, skirting: HEX.ink, lettering: HEX.tomato },
  wallOffset: 11.5,
  ceiling: HEX.bayFloorA,
  truss: HEX.tomato,
  lampCap: HEX.ink,
  bunting: [HEX.mustard, HEX.ink, HEX.orange, HEX.paper],
  bannerInks: [HEX.tomato, HEX.mustard, HEX.teal],
};

const CLOSING_BELL_THEME = {
  ...FRESH_HALL_THEME,
  floorTiles: [HEX.closingFloorA, HEX.closingFloorB],
  hallFloor: HEX.wood,
  edgeLine: HEX.ink,
  kerb: [HEX.tomato, HEX.paper],
  shelves: { left: WARM_SECTIONS, right: [WARM_SECTIONS[1], [HEX.ink, 'tomato', 'mustard', 'SNACKS', ['jar', 'tin', 'cereal', 'tin']], WARM_SECTIONS[3]] },
  wall: { ground: HEX.paperLight, stripes: [HEX.tomato, HEX.ink, HEX.tomato, HEX.gold], sun: HEX.ink, sunRay: HEX.tomato, skirting: HEX.ink, lettering: HEX.tomato },
  truss: HEX.tomato,
  lampCap: HEX.ink,
  bunting: [HEX.tomato, HEX.ink, HEX.paper, HEX.gold],
  bannerInks: [HEX.tomato, HEX.ink, HEX.orange],
};

const THEMES = {
  'fresh-hall': FRESH_HALL_THEME,
  'frozen-vault': FROZEN_VAULT_THEME,
  'loading-bay': LOADING_BAY_THEME,
  'closing-bell': CLOSING_BELL_THEME,
};

export function themeOf(circuit) {
  const theme = THEMES[circuit.departmentId] ?? FRESH_HALL_THEME;
  // Fresh Hall itself is signposted by goods; every other track by the names of its corners.
  if (theme.bannerInks || circuit.id !== circuit.departmentId) {
    return { ...theme, banners: cornerBanners(circuit.corners, theme.bannerInks ?? [HEX.orange, HEX.teal, HEX.tomato]) };
  }
  if (!circuit.reversed) return theme;
  return { ...theme, banners: theme.banners.map(([word, sFrac, ink]) => [word, 1 - sFrac, ink]) };
}
