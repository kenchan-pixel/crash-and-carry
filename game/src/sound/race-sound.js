// The whole sound of a race on one audio context: rolling carts, crashes around the player, the till,
// the tannoy and the piped music. Works on a live context and on an offline one (tests/measure-sound.mjs).

import { findIncoming } from '../incoming-goods.js';
import { createCountdownDrum } from './countdown-drum.js';
import { createCrashesAndThrows } from './crashes-and-throws.js';
import { createMixingDesk } from './mixing-desk.js';
import { createRollingCart } from './rolling-cart.js';
import { createStoreMusic } from './store-music.js';
import { createTillAndTannoy } from './till-and-tannoy.js';
import { createInstruments } from './tones-and-noise.js';
import { heardFrom } from './where-it-comes-from.js';

const AT_THE_PLAYER = Object.freeze({ pan: 0, loudness: 1 });
const TOO_FAINT = 0.04;
const SCRAPE_REST_SEC = 0.18;
const MESSY_GOODS = new Set(['watermelon', 'pyramid-melon']);

export function createRaceSound(ctx) {
  const desk = createMixingDesk(ctx);
  const instruments = createInstruments(ctx);
  const crashes = createCrashesAndThrows(instruments);
  const till = createTillAndTannoy(ctx, instruments, desk);
  const drum = createCountdownDrum(instruments, desk);
  const music = createStoreMusic(ctx, instruments, desk);
  const playerCart = createRollingCart(ctx, instruments.noiseBuffer, desk.effects);
  const nearestRival = createRollingCart(ctx, instruments.noiseBuffer, desk.effects);
  const lastScrape = new Map();
  let lastTier = 0;
  let warnedOf = null;

  const HEARD = {
    'spin-hit'(out, event) {
      if (MESSY_GOODS.has(event.sourceKind)) crashes.splat(out);
      else crashes.knock(out);
      crashes.spin(out);
      crashes.goodsClatter(out, event.droppedCount);
      if (event.isPlayer) desk.duckMusic(0.3, 0.7);
    },
    'shield-block': (out) => crashes.clang(out),
    'wall-bump'(out, event) {
      if (ctx.currentTime - (lastScrape.get(event.racerId) ?? -1) < SCRAPE_REST_SEC) return;
      lastScrape.set(event.racerId, ctx.currentTime);
      crashes.scrape(out);
    },
    'oil-slip': (out) => crashes.slither(out),
    'tp-snag': (out) => crashes.slither(out),
    'flour-cloud': (out) => crashes.poof(out),
    'pyramid-collapse': (out) => crashes.avalanche(out),
    'fizz-boost': (out) => crashes.popBottle(out),
    'boost-pad': (out) => crashes.rollOverArrows(out),
    ram(out, event) {
      crashes.ram(out);
      if (event.goodId) crashes.goodsClatter(out, 1);
      if (event.isPlayer) desk.duckMusic(0.3, 0.4);
    },
    'push-tap': (out, event) => event.isPlayer && crashes.pushCart(out, event.accurate),
    slipstream: (out, event) => event.isPlayer && crashes.drawInAir(out),
    lighter: (out, event) => event.isPlayer && crashes.boostKick(out, 1),
    jump: (out) => crashes.takeOff(out),
    stunt: (out, event) => event.isPlayer && crashes.boostKick(out, 1),
    landing(out, event) {
      crashes.touchDown(out);
      if (event.isPlayer) crashes.boostKick(out, event.hasStunt ? 2 : 1);
    },
    'gate-smashed'(out, event) {
      crashes.ram(out);
      crashes.clang(out);
      crashes.avalanche(out);
      crashes.goodsClatter(out, 5);
      if (event.isPlayer) desk.duckMusic(0.3, 0.8);
    },
    restock: (out) => crashes.setDownGood(out),
    'belt-delivery': (out) => crashes.setDownGood(out),
    'item-used': (out, event) => !event.isPlayer && crashes.throwGood(out, event.goodId),
  };

  function hearEvents(events, player) {
    for (const event of events) {
      if (!HEARD[event.type]) continue;
      const place = event.isPlayer ? AT_THE_PLAYER : heardFrom(event, player);
      if (place.loudness > TOO_FAINT) HEARD[event.type](instruments.from(desk.effects, place), event);
    }
  }

  function followCarts({ racers, player }) {
    playerCart.follow(player, AT_THE_PLAYER);
    let closest = null;
    let place = { loudness: 0 };
    for (const racer of racers) {
      if (racer === player || racer.finished) continue;
      const heard = heardFrom(racer, player);
      if (heard.loudness > place.loudness) [closest, place] = [racer, heard];
    }
    if (closest) nearestRival.follow(closest, { pan: place.pan, loudness: place.loudness * 0.6 });
    else nearestRival.hush();

    // A bright ping each time the drift charge climbs a tier
    const { tier } = player.drift;
    if (tier > lastTier) instruments.tone(desk.effects, { type: 'sine', freq: [0, 1047, 1319, 1568][tier], length: 0.22, gain: 0.12 });
    lastTier = tier;
  }

  // One warning per thrown good, together with the card on the screen
  function warnOfIncoming(state) {
    const incoming = findIncoming(state);
    if (!incoming || incoming.uid === warnedOf) return;
    warnedOf = incoming.uid;
    till.warn();
  }

  // Once per frame. `state` is null while no race is running (menus, pause); musicLap 0 is no music.
  function follow({ volumes, musicLap, state, events }) {
    desk.setFaders(volumes);
    music.follow(musicLap);
    if (state?.phase === 'racing' || state?.phase === 'grid') {
      hearEvents(events, state.player);
      followCarts(state);
      if (state.phase === 'grid') drum.followTempo(state.gridTimer);
      warnOfIncoming(state);
    } else {
      playerCart.hush();
      nearestRival.hush();
      warnedOf = null;
    }
  }

  return {
    follow,
    open: desk.open,
    close: desk.close,
    playBeep: (price) => till.beep(price),
    playCountdown: (step, isGo) => (isGo ? drum.go() : drum.beat(step)),
    playLapChime: (isFinalLap) => till.lap(isFinalLap),
    playFinishFanfare: () => till.finish(),
    playThrow: (goodId) => crashes.throwGood(desk.effects, goodId),
    playHorn: (isAirHorn) => crashes.honk(desk.effects, isAirHorn),
    playBoost: (tier) => crashes.boostKick(desk.effects, tier),
    playKnock: () => crashes.knock(desk.effects),
  };
}
