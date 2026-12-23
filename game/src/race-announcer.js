// Turns simulation events into what the shopper hears and reads: till beeps, chimes and paper notices.

import { EXPRESS_LANE, PALETTE, SMASH } from './tuning.js';
import { getBasketLoad, getGoodSpec } from './cart-load.js';
import { reportHit } from './hit-reports.js';
import { ordinal, shortName, stopwatch } from './price-lettering.js';

// learned: what the shopper has done already and needs no tip for, see first-tips.js. stampAlbum(goodId, variant)
// files a goods card and returns the album prize it won, if any. honk() sounds the shopper's horn.
export function createRaceAnnouncer({ audio, hud, lapClock, learned, stampAlbum, honk }) {
  function announceCount({ out, cartsLeft }) {
    const playerAt = out.findIndex((cart) => cart.isPlayer);
    if (playerAt >= 0) {
      audio.playKnock();
      hud.showToast(`${ordinal(cartsLeft + out.length - playerAt)}: YOU ARE OUT!`, 'YOUR BASKET WAS TOO LIGHT', PALETTE.tomato);
      return;
    }
    audio.playBeep(90);
    hud.showToast(
      `${out.map((cart) => shortName(cart.name)).join(' + ')} OUT!`,
      cartsLeft === 2 ? 'LAST 2: HIGHEST TOTAL DUE WINS' : `${cartsLeft} LEFT · SHELVES REFILLED`,
      PALETTE.orange
    );
  }

  return function announce(events, sim) {
    const prizes = [];
    const fileStamp = (goodId, variant) => {
      const won = stampAlbum(goodId, variant);
      if (won) prizes.push(won);
    };
    for (const ev of events) {
      const hit = reportHit(ev, sim.state);
      if (hit) hud.showToast(hit.title, hit.sub, hit.color);
      if (ev.type === 'countdown-beep') {
        audio.playCountdown(ev.step, ev.isGo);
        if (ev.isGo) {
          audio.startMusic(1);
          if (sim.state.lastBasket) hud.showToast('LAST BASKET!', 'EVERY LAP THE LOWEST 2 BASKETS LEAVE', PALETTE.tomato);
          else if (sim.state.spree) hud.showToast('90 SECOND SPREE!', 'EVERY TRIP PAST THE TILL IS RUNG UP', PALETTE.tomato);
          else hud.showToast('DOORS OPEN!', sim.state.timeTrial ? 'TRAVEL LIGHT & DRIFT!' : 'GRAB GOODS & DRIFT!', PALETTE.orange);
        }
      } else if (ev.type === 'push-hop' && ev.isPlayer) {
        if (ev.accurate) {
          audio.playBoost(2);
          honk();
          hud.showToast('PERFECT START!', '4 OUT OF 4: LAUNCH BOOST', PALETTE.mustard);
        } else {
          audio.playBeep(18);
        }
      } else if ((ev.type === 'pickup' || ev.type === 'pickup-dropped') && ev.isPlayer) {
        audio.playBeep(ev.price);
        learned.pickup = true;
        fileStamp(ev.goodId, ev.golden ? 'golden' : 'normal');
        const spec = getGoodSpec(ev.goodId);
        hud.showToast(
          `${ev.golden ? 'GOLD ' : ''}${spec.label} +$${ev.price}`,
          `LOAD ${getBasketLoad(sim.state.player.basket)}/${sim.state.player.basket.capacity}`,
          ev.golden ? PALETTE.gold : PALETTE.mustard,
          { minor: true }
        );
      } else if (ev.type === 'basket-full' && ev.isPlayer) {
        audio.playBeep(6);
        hud.showToast(
          `NO ROOM! LOAD ${getBasketLoad(sim.state.player.basket)}/${sim.state.player.basket.capacity}`,
          'THROW THE TOP ITEM TO MAKE ROOM',
          PALETTE.tomato
        );
      } else if (ev.type === 'item-used' && ev.isPlayer) {
        audio.playThrow(ev.goodId);
        learned.throwItem = true;
        fileStamp(ev.goodId, 'hit');
        if (ev.behind) learned.throwBack = true;
        hud.showToast(ev.label, `-$${ev.lostPrice} SPENT`, PALETTE.orange);
      } else if (ev.type === 'lighter' && ev.isPlayer) {
        hud.showToast('LIGHTER! +SPEED', 'HEAVY GOODS GIVE A KICK WHEN YOU ARE BEHIND', PALETTE.mustard);
      } else if (ev.type === 'fizz-boost' && ev.isPlayer) {
        learned.boost = true;
      } else if (ev.type === 'fizz-empty' && ev.isPlayer) {
        audio.playBeep(6);
        hud.refuseBoost();
      } else if (ev.type === 'goods-swapped' && ev.isPlayer) {
        audio.playBeep(20);
        learned.swap = true;
      } else if (ev.type === 'slipstream' && ev.isPlayer) {
        if (!learned.slipstream) hud.showToast('SLIPSTREAM!', 'PULLED ALONG: NOW SWING OUT', PALETTE.teal);
        learned.slipstream = true;
      } else if (ev.type === 'boost-pad' && ev.isPlayer) {
        learned.pad = true;
      } else if (ev.type === 'ram' && ev.byPlayer) {
        hud.showToast('RAMMED!', 'HALF A BOOST FOR YOUR BOTTLE', PALETTE.mustard);
      } else if (ev.type === 'ram' && ev.isPlayer) {
        hud.showToast('YOU WERE RAMMED!', 'GOODS ARE SAFE: RAM THEM BACK', PALETTE.tomato);
      } else if (ev.type === 'drift-boost' && ev.isPlayer) {
        audio.playBoost(ev.tier);
        learned.drift = true;
        hud.showToast(['MINI BOOST!', 'SUPER BOOST!', 'MEGA BOOST!'][ev.tier - 1], 'THE DRIFT FILLED YOUR BOTTLE', PALETTE.mustard);
      } else if (ev.type === 'shutter-scrape' && ev.isPlayer) {
        audio.playKnock();
        hud.showToast('SHUTTER SCRAPED!', 'TOP ITEM KNOCKED OFF', PALETTE.tomato);
      } else if (ev.type === 'flour-cloud' && ev.isPlayer) {
        audio.playBeep(14);
      } else if (ev.type === 'shield-block' && ev.isPlayer) {
        audio.playBeep(90);
        hud.showToast('TV SHIELD BLOCKED!', 'GOODS SAVED', PALETTE.teal);
      } else if (ev.type === 'jump' && ev.isPlayer) {
        hud.showToast('BIG AIR!', learned.stunt ? 'LIGHT CARTS FLY' : 'DRIFT BUTTON: STUNT', PALETTE.teal);
      } else if (ev.type === 'stunt' && ev.isPlayer) {
        learned.stunt = true;
        hud.showToast('STUNT!', 'BIGGER BOOST ON LANDING', PALETTE.mustard);
      } else if (ev.type === 'express-blocked' && ev.isPlayer) {
        audio.playKnock();
        const isHeavyEnough = getBasketLoad(sim.state.player.basket) >= SMASH.minLoad;
        hud.showToast(
          isHeavyEnough ? 'TOO SLOW TO SMASH IT!' : 'TOO HEAVY TO FLY!',
          isHeavyEnough ? 'HIT THE GATE AT SPEED' : `LOAD ${EXPRESS_LANE.maxLoad} OR LESS FLIES, ${SMASH.minLoad}+ SMASHES`,
          PALETTE.tomato
        );
      } else if (ev.type === 'gate-smashed') {
        const { name } = sim.state.racers.find((racer) => racer.id === ev.racerId);
        if (ev.isPlayer) learned.smash = true;
        hud.showToast(ev.isPlayer ? 'SMASHED OPEN!' : `${shortName(name)} SMASHED A GATE!`, `EVERYONE CAN CUT ${ev.savedMeters} M NOW`, ev.isPlayer ? PALETTE.mustard : PALETTE.teal);
      } else if (ev.type === 'lap-advance' && ev.isPlayer && sim.state.spree) {
        lapClock.crossLine(sim.state.raceElapsedSec); // the till has its own notice: 'rung-up'
      } else if (ev.type === 'rung-up' && ev.isPlayer) {
        audio.playBeep(ev.value > 0 ? 90 : 6);
        if (ev.value > 0) hud.showToast(`RUNG UP $${ev.value}!`, 'EMPTY CART: GO AGAIN, FASTER', PALETTE.gold);
        else hud.showToast('NOTHING TO RING UP', 'FILL YOUR CART THIS TIME', PALETTE.teal);
      } else if (ev.type === 'last-call') {
        audio.playLapChime(true);
        audio.startMusic(3); // the fast tune of a last lap
        hud.showToast(`LAST CALL: ${ev.secLeft} SECONDS!`, 'GOODS STILL IN THE CART COUNT HALF', PALETTE.tomato);
      } else if (ev.type === 'lap-advance' && ev.isPlayer) {
        audio.playLapChime(ev.isFinalLap);
        lapClock.crossLine(sim.state.raceElapsedSec);
        audio.startMusic(ev.lap);
        const lap2Note =
          sim.state.circuit.departmentId === 'frozen-vault'
            ? 'FREEZER MIST ROLLING IN!'
            : sim.state.circuit.departmentId === 'loading-bay'
              ? 'DOUBLE FORKLIFTS ACTIVE!'
              : sim.state.circuit.departmentId === 'closing-bell'
                ? 'SHUTTERS DROPPING · LIGHTS DIM!'
                : 'PRODUCE PYRAMID LIVE!';
        const lapNote = sim.state.lastBasket ? 'LOWEST 2 BASKETS GO HOME' : ev.thawLoss > 0 ? `YOUR TURKEY THAWS: -$${ev.thawLoss}` : `TUNED UP: FASTER, +1 BOOST${ev.isFinalLap ? '' : ` · ${lap2Note}`}`;
        const lapTime = sim.state.timeTrial?.lapTimes.at(-1);
        hud.showToast(
          ev.isFinalLap ? `FINAL LAP ${ev.lap}/${sim.state.totalLaps}!` : `LAP ${ev.lap}/${sim.state.totalLaps}`,
          lapTime ? `LAP TIME ${stopwatch(lapTime)}` : lapNote,
          ev.isFinalLap ? PALETTE.tomato : PALETTE.teal
        );
      } else if (ev.type === 'basket-in-danger') {
        audio.playKnock();
        hud.showToast('BASKET TOO LIGHT!', `GRAB $${ev.needs} MORE OR LEAVE AT THE LINE`, PALETTE.tomato);
      } else if (ev.type === 'baskets-counted') {
        announceCount(ev);
      } else if (ev.type === 'shopping-list-swap' && !sim.state.timeTrial) {
        hud.showToast('SOLD OUT: NEW LIST!', ev.label, PALETTE.mustard);
      } else if (ev.type === 'pyramid-collapse') {
        hud.showToast('MELON AVALANCHE!', '8 FREE MELONS ON FLOOR', PALETTE.avocado);
      }
    }
    for (const prize of prizes) {
      audio.playLapChime(true);
      hud.showToast(`${prize.label} WON!`, prize.onceWon, PALETTE.gold);
    }
  };
}
