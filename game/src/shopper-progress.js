// What a shopper carries from race to race: records, the running Cup, the album and, for each of the eight carts,
// its own stamps, upgrades and looks. The cart that is raced most becomes the strongest.

import { cleanPutAway } from './album-prizes.js';
import { cleanStyle, readRecords } from './cart-style.js';
import { sanitizeCupState } from './cup-progress.js';
import { sanitizeAlbum } from './goods-album.js';
import { createSaveSlot, savedNumber } from './save-slot.js';
import { RACERS } from './shopper-roster.js';
import { sanitizeUpgrades } from './stamp-card.js';
import { cleanTrackTotals } from './track-records.js';

export const PROGRESS_KEY = 'crash_and_carry_progress_v1';
const FIRST_DAY_STATES = ['', 'skipped', 'done'];
const FIRST_CART = 'kit';
const CART_FIELDS = ['totalStamps', 'spentStamps', 'upgrades', 'style'];

const wholeNumber = (value) => Math.max(0, Math.round(savedNumber(value) || 0));

// Slots from before every cart had its own card hold one set of stamps: it was earned with KIT's cart.
function cleanCarts(saved) {
  const carts = saved.carts && typeof saved.carts === 'object' ? saved.carts : { [FIRST_CART]: saved };
  return Object.fromEntries(RACERS.map(({ id }) => [id, {
    totalStamps: wholeNumber(carts[id]?.totalStamps),
    spentStamps: wholeNumber(carts[id]?.spentStamps),
    upgrades: sanitizeUpgrades(carts[id]?.upgrades),
    style: carts[id]?.style,
  }]));
}

// The chosen cart's own fields also stand at the top level, where the till and the race read them.
export function cleanProgress(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  const chosenCart = RACERS.some(({ id }) => id === saved.chosenCart) ? saved.chosenCart : FIRST_CART;
  const progress = {
    bestTotalDue: wholeNumber(saved.bestTotalDue),
    bestSpree: wholeNumber(saved.bestSpree),
    trackTotals: cleanTrackTotals(saved.trackTotals),
    racesCompleted: wholeNumber(saved.racesCompleted),
    wins: wholeNumber(saved.wins),
    firstDay: FIRST_DAY_STATES.includes(saved.firstDay) ? saved.firstDay : '',
    cup: sanitizeCupState(saved.cup),
    album: sanitizeAlbum(saved.album),
    prizesPutAway: cleanPutAway(saved.prizesPutAway),
    chosenCart,
    carts: cleanCarts(saved),
  };
  const records = readRecords(progress);
  for (const [id, cart] of Object.entries(progress.carts)) cart.style = cleanStyle(cart.style, id, records);
  return { ...progress, ...progress.carts[chosenCart] };
}

// Somebody who has neither trained nor finished a race: the title offers them the FIRST DAY.
export const isNewcomer = ({ firstDay, racesCompleted }) => firstDay === '' && racesCompleted === 0;

// The player goes on in another cart: the two shoppers swap what they have scored in the Cup so far.
function changeSeatInCup(cup, fromId, toId) {
  const swap = ({ [fromId]: left, [toId]: taken, ...others }) =>
    ({ ...others, ...(taken !== undefined && { [fromId]: taken }), ...(left !== undefined && { [toId]: left }) });
  return fromId === toId ? cup : { ...cup, points: swap(cup.points), lastRaceTotals: swap(cup.lastRaceTotals) };
}

export function createShopperProgress(openStorage) {
  const slot = createSaveSlot(PROGRESS_KEY, cleanProgress, openStorage);

  // Stamps, upgrades and style handed in here are written to the chosen cart.
  function save(changes) {
    const before = slot.load();
    const after = {
      ...before,
      ...changes,
      bestTotalDue: Math.max(before.bestTotalDue, wholeNumber(changes.bestTotalDue)),
    };
    const cart = { ...after.carts[after.chosenCart] };
    for (const field of CART_FIELDS) {
      if (!(field in changes)) continue;
      cart[field] = typeof changes[field] === 'object' ? { ...cart[field], ...changes[field] } : changes[field];
    }
    after.carts = { ...after.carts, [after.chosenCart]: cart };
    return slot.store(after);
  }

  // In a running Cup the points stay with the shopper in the seat, not with the cart that was left.
  function chooseCart(id) {
    const { chosenCart, cup } = slot.load();
    return save({ chosenCart: id, cup: changeSeatInCup(cup, chosenCart, id) });
  }

  return { load: slot.load, save, chooseCart, isKeptAfterVisit: slot.isKeptAfterVisit };
}
