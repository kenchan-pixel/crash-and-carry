// MY CART: every cart keeps its own stamps, parts and looks, old saves are KIT's, and looks open up through play.

import test from 'node:test';
import assert from 'node:assert/strict';

import { CART_STYLES, dressShopper, newlyOpened, shopperOf, usualStyle } from '../game/src/cart-style.js';
import { cartLevel, upgradesReady } from '../game/src/cart-level.js';
import { stylePages } from '../game/src/dress-up-page.js';
import { FLAG_PRINTS } from '../game/src/flag-prints.js';
import { createForgetfulStorage } from '../game/src/save-slot.js';
import { cleanProgress, createShopperProgress } from '../game/src/shopper-progress.js';
import { RACERS } from '../game/src/shopper-roster.js';
import { applyStampUpgrade } from '../game/src/stamp-card.js';

test('an old save gives its stamps and upgrades to KIT and leaves the other carts new', () => {
  const progress = cleanProgress({ totalStamps: 20, spentStamps: 12, upgrades: { wheels: 2 }, wins: 3 });
  assert.equal(progress.chosenCart, 'kit');
  assert.deepEqual([progress.totalStamps, progress.spentStamps, progress.upgrades.wheels, progress.wins], [20, 12, 2, 3]);
  assert.deepEqual(progress.carts.kit.upgrades, progress.upgrades);
  assert.equal(Object.keys(progress.carts).length, RACERS.length);
  for (const { id } of RACERS.filter((racer) => racer.id !== 'kit')) assert.equal(progress.carts[id].totalStamps + cartLevel(progress.carts[id]), 0, id);
  assert.deepEqual(cleanProgress(progress), progress, 'cleaning twice changes nothing');
});

test('stamps, upgrades and style stay with the cart that was driven', () => {
  const progress = createShopperProgress(createForgetfulStorage());
  progress.save({ totalStamps: 13, style: { paint: 'teal' } });
  progress.save(applyStampUpgrade(progress.load(), 'bumper').progress);
  assert.equal(upgradesReady(progress.load()), 1);

  progress.chooseCart('nan');
  const nan = progress.load();
  assert.deepEqual([nan.totalStamps, nan.spentStamps, cartLevel(nan), nan.style.paint], [0, 0, 0, 'own']);
  progress.save({ totalStamps: nan.totalStamps + 6 });
  progress.save(applyStampUpgrade(progress.load(), 'wheels').progress);
  assert.equal(progress.load().carts.kit.totalStamps, 13);

  progress.chooseCart('kit');
  const kit = progress.load();
  assert.deepEqual([kit.totalStamps, kit.spentStamps, kit.upgrades.bumper, kit.upgrades.wheels, kit.style.paint], [13, 6, 1, 0, 'teal']);
  assert.deepEqual([kit.carts.nan.spentStamps, kit.carts.nan.upgrades.wheels], [6, 1]);
});

test('whoever changes carts during a Cup takes the points along', () => {
  const progress = createShopperProgress(createForgetfulStorage());
  progress.save({ cup: { active: true, raceIndex: 1, completedRaces: 1, points: { kit: 10, olga: 7, gus: 5 } } });
  progress.chooseCart('olga');
  assert.deepEqual(progress.load().cup.points, { kit: 7, olga: 10, gus: 5 });
  progress.chooseCart('ines');
  assert.deepEqual(progress.load().cup.points, { kit: 7, ines: 10, gus: 5 });
});

test('unknown and locked looks fall back to the usual ones of that cart', () => {
  const styled = (style, records = {}) => cleanProgress({ ...records, chosenCart: 'gus', carts: { gus: { style } } }).style;
  assert.deepEqual(styled({ paint: '<b>', flag: 'constructor', ornament: 7 }), usualStyle('gus'));
  assert.deepEqual(styled({ paint: 'gold', flag: 'sunburst', ornament: 'duck' }), usualStyle('gus'));
  assert.deepEqual(styled({ paint: 'gold', flag: 'sunburst', ornament: 'duck' }, { wins: 2, racesCompleted: 2 }), { paint: 'gold', flag: 'sunburst', ornament: 'duck' });
  assert.equal(cleanProgress({ chosenCart: 'stackleby', carts: 'x' }).chosenCart, 'kit');
});

test('each kind of look has free choices and some to look forward to, and a race names what it opened', () => {
  for (const [kind, { options }] of Object.entries(CART_STYLES)) {
    assert.ok(options.length >= 6 && options.filter(({ opens }) => !opens).length >= 3 && options.some(({ opens }) => opens), kind);
    for (const { opens } of options) if (opens) assert.match(opens.ask, /^(FINISH|WIN|EARN|RING UP) /);
  }
  for (const { id } of CART_STYLES.flag.options) assert.ok(id === 'none' || FLAG_PRINTS[id], id);
  const before = cleanProgress({});
  assert.deepEqual(newlyOpened(before, cleanProgress({ racesCompleted: 1 })), ['RUBBER DUCK']);
  assert.deepEqual(newlyOpened(before, before), []);
});

test('paint changes the ink of the cart and nothing the rules read', () => {
  const progress = cleanProgress({ chosenCart: 'theo', carts: { theo: { style: { paint: 'teal' } } } });
  const theo = shopperOf(progress);
  const { colorHex, stripeHex, flag, ornament, ...rest } = dressShopper(theo, progress.style);
  assert.notEqual(colorHex, theo.colorHex);
  assert.deepEqual({ ...rest, colorHex: theo.colorHex }, { ...theo });
  assert.deepEqual([typeof stripeHex, flag, ornament], ['number', 'none', 'none']);
});

test('the paint picked last is on the cart, also when the album prize lay over it', () => {
  const open = cleanProgress({ chosenCart: 'kit' }).album;
  const album = Object.fromEntries(Object.keys(open).map((id) => [id, { normal: true, golden: true, hit: true }]));
  const won = cleanProgress({ album });
  const pressed = (progress) => [...stylePages(progress).matchAll(/data-(?:look|prize)="(paint:\w+|chromePaint)" aria-pressed="true"/g)].map(([, id]) => id);
  assert.deepEqual(pressed(won), ['chromePaint'], 'a won prize is used at once');
  assert.deepEqual(pressed(cleanProgress({ album, prizesPutAway: { chromePaint: true }, carts: { kit: { style: { paint: 'teal' } } } })), ['paint:teal']);
  assert.match(stylePages(cleanProgress({})), /data-prize="chromePaint" aria-pressed="false" disabled/);
});
