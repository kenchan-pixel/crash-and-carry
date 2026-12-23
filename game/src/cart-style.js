// What the shopper has chosen to make a cart their own, and what each choice asks before it opens up.
// Looks only: nothing in here is ever read by the rules of a race.

import { HEX } from './store-palette.js';
import { RACERS } from './shopper-roster.js';

// Bonnet stripe and trimmings of every shopper's cart as it left the shop floor
export const USUAL_STRIPES = Object.freeze({
  kit: HEX.paper, nan: HEX.mustard, olga: HEX.paperLight, theo: HEX.tomato, gus: HEX.orangeMuted,
  ines: HEX.tomato, twins: HEX.paper, dash: HEX.mustard, stackleby: HEX.gold,
});

// The album prize goes over whatever paint is on the cart
export const CHROME_INKS = Object.freeze({ mainHex: HEX.frostFloorB, stripeHex: HEX.rivalNavy });

const races = (atLeast) => ({ record: 'racesCompleted', atLeast, ask: `FINISH ${atLeast} RACE${atLeast > 1 ? 'S' : ''}` });
const wins = (atLeast) => ({ record: 'wins', atLeast, ask: `WIN ${atLeast} RACE${atLeast > 1 ? 'S' : ''}` });
const stamps = (atLeast) => ({ record: 'stampsEarned', atLeast, ask: `EARN ${atLeast} STAMPS` });
const total = (atLeast) => ({ record: 'bestTotalDue', atLeast, ask: `RING UP $${atLeast}` });

// OWN is the colour the shopper came in. The stripe on the bonnet has to stand out from the paint.
const PAINTS = [
  { id: 'own', label: 'OWN COLOUR' },
  { id: 'teal', label: 'TEAL', mainHex: HEX.teal, stripeHex: HEX.mustard },
  { id: 'avocado', label: 'AVOCADO', mainHex: HEX.avocado, stripeHex: HEX.paper },
  { id: 'ice', label: 'ICE BLUE', mainHex: HEX.frostGlow, stripeHex: HEX.tomato },
  { id: 'rust', label: 'RUST', mainHex: HEX.orangeMuted, stripeHex: HEX.paper },
  { id: 'chocolate', label: 'CHOCOLATE', mainHex: HEX.wood, stripeHex: HEX.mustard, opens: races(2) },
  { id: 'milk', label: 'MILK', mainHex: HEX.paper, stripeHex: HEX.tomato, opens: stamps(12) },
  { id: 'gold', label: 'GOLD', mainHex: HEX.gold, stripeHex: HEX.ink, opens: wins(2) },
  { id: 'liquorice', label: 'LIQUORICE', mainHex: HEX.ink, stripeHex: HEX.gold, opens: wins(5) },
];

const FLAGS = [
  { id: 'none', label: 'NO FLAG' },
  { id: 'halves', label: 'BAND' },
  { id: 'stripes', label: 'STRIPES' },
  { id: 'star', label: 'STARS' },
  { id: 'checks', label: 'CHECKS', opens: races(3) },
  { id: 'bolt', label: 'BOLT', opens: stamps(18) },
  { id: 'sunburst', label: 'SUNBURST', opens: wins(1) },
  { id: 'jolly', label: 'JOLLY TROLLEY', opens: wins(3) },
];

const ORNAMENTS = [
  { id: 'none', label: 'BARE NOSE' },
  { id: 'pineapple', label: 'PINEAPPLE' },
  { id: 'toaster', label: 'TOASTER' },
  { id: 'duck', label: 'RUBBER DUCK', opens: races(1) },
  { id: 'gnome', label: 'GARDEN GNOME', opens: total(1500) },
  { id: 'horns', label: 'BULL HORNS', opens: wins(1) },
];

// kind -> its printed name and its choices, in the order the card lays them out.
export const CART_STYLES = Object.freeze({
  paint: { label: 'PAINT', options: PAINTS },
  flag: { label: 'FLAG', options: FLAGS },
  ornament: { label: 'ON THE NOSE', options: ORNAMENTS },
});

// KIT has always raced under a flag; the others hang one up when they like.
export function usualStyle(cartId) {
  return { paint: 'own', flag: cartId === 'kit' ? 'halves' : 'none', ornament: 'none' };
}

// The records that open things up. Stamps count over all carts together, spent or not.
export function readRecords({ racesCompleted, wins: won, bestTotalDue, carts = {} }) {
  const stampsEarned = Object.values(carts).reduce((sum, { totalStamps }) => sum + totalStamps, 0);
  return { racesCompleted, wins: won, bestTotalDue, stampsEarned };
}

export const isOpen = ({ opens }, records) => !opens || records[opens.record] >= opens.atLeast;

// Whatever a save slot holds: only choices that exist and are open, else the usual look of that cart.
export function cleanStyle(raw, cartId, records) {
  const usual = usualStyle(cartId);
  return Object.fromEntries(Object.entries(CART_STYLES).map(([kind, { options }]) => {
    const chosen = options.find(({ id }) => id === raw?.[kind]);
    return [kind, chosen && isOpen(chosen, records) ? chosen.id : usual[kind]];
  }));
}

// The names of everything that opened up between two readings of the progress, the toys first.
export function newlyOpened(before, after) {
  const [then, now] = [readRecords(before), readRecords(after)];
  return Object.values(CART_STYLES).reverse().flatMap(({ options }) => options.filter((option) => !isOpen(option, then) && isOpen(option, now)).map(({ label }) => label));
}

// The two inks a paint stands for on this shopper's cart.
export function paintInks(paint, spec) {
  const { mainHex = spec.colorHex, stripeHex = USUAL_STRIPES[spec.id] } = PAINTS.find(({ id }) => id === paint) ?? {};
  return { mainHex, stripeHex };
}

// What the cart builder and the HUD need to know of a style, laid over the shopper's roster entry.
export function dressShopper(spec, { paint, ...hungOn }) {
  const { mainHex, stripeHex } = paintInks(paint, spec);
  return { ...spec, ...hungOn, colorHex: mainHex, stripeHex };
}

// The roster entry of the shopper whose cart is being raced and kept in the garage.
export const shopperOf = ({ chosenCart }) => RACERS.find(({ id }) => id === chosenCart);
