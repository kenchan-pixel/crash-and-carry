# crash-and-carry

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kenchan-pixel/crash-and-carry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kenchan-pixel/crash-and-carry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**CRASH & CARRY: Buy One, Get Wrecked** is a 3D kart racer in shopping carts, set on closing night at a 1970s supermarket and drawn like its discount flyer. It runs in the browser, offline, with no build step.

**Play it:** https://kenchan-pixel.github.io/crash-and-carry/game/ (keyboard or phone in landscape)

![Lap 2 of 3, fourth of eight: Kit drifts a nearly full cart towards a row of goods with two rivals alongside](screenshots/01-drift-for-the-row-of-goods.jpg)

## One rule runs the race

Every good in your cart is money, weight and ammunition at once.

- **Grab it** from the rows across the aisle, dearest nearest the shelf, and it stacks up behind you. More load means a lower top speed, slower pickup and wider turns.
- **Throw it** with E and it leaves your bill: melons roll and spin a rival, soda boosts, oil slicks, a TV blocks one hit, toilet roll slows whoever follows, frozen turkey goes through two carts, flour leaves a cloud that slows, a vacuum cleaner pulls in goods from half the aisle for three seconds.
- **Check out** and what is left is multiplied. First across gets x5. Everyone else starts at x3 and loses 0.5 every second.

The next good up says what it does, and every hit says who hit whom and what fell out.

So the leader is slow and rich, the chaser is light and armed, and the EXPRESS lane only opens for carts carrying 8 or less.

| Eight carts on the grid | A melon spins a rival | First across by 0.08 s |
| --- | --- | --- |
| ![Eight carts wait under the CHECKOUT arch in Loading Bay](screenshots/02-eight-carts-on-the-grid.jpg) | ![Dash spins out in Frozen Vault and drops two goods](screenshots/03-melon-spins-a-rival.jpg) | ![The till prints a winning receipt in Closing Bell](screenshots/04-first-across-receipt.jpg) |

## How a race goes

1. Three beeps, then **push**: tap W on each beat and Space to hop on. A clean rhythm is a launch boost.
2. Three laps against seven shoppers, each with a line, a target load and a temper of their own.
3. Hold Space or Shift in a bend to **drift**. Three charge levels, three boost lengths. A hit spins you exactly once, drops part of your load, and you push yourself back in.
4. Cross the line and the till prints your receipt, line by line.

Four departments with five tracks each, all twenty also raced in reverse: Fresh Hall, Frozen Vault with its ice patches, Loading Bay with forklifts crossing, and Closing Bell where the shutters come down. The new tracks are drawn as things from the store: a fish, a fork, a door key. The STORE DIRECTORY on the title page shows them all.

- **Quick race**, a **five-race Cup** through the whole store, and one Cup per department.
- **Last Basket**: four laps, and the two lowest baskets go home after each of the first three. You are warned while there is still time to load up.
- **Time Trial**: three laps alone against the ghost of your best run.

Around them: stamps that buy cart parts, twelve shopping list goals, and a goods album of 24 stamps with three prizes: chrome paint, an air horn and a gold receipt.

| Key | Does |
| --- | --- |
| W A S D or arrows | drive and steer; tap W on the beat to push off |
| Space or Shift | hop on at the start, then hold to drift |
| E or click | throw the top good; with S held, a melon or turkey rolls behind you |
| F | pop the bottle for a boost |
| Q or wheel | swap to another good |
| H | horn |
| R, Esc | restart, pause; a pause in mid-race ends with a 3-2-1 count |

Every control can be given another key in the settings, and the hints on screen follow. Esc always pauses.

## Run it

```sh
node serve.ts
```

Then open `http://localhost:8080` in desktop Chrome. To build the make.fun submission output locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it is built

- `game/src/race-rules.js` steps the whole race 60 times a second from a seed, with no graphics in it. `cart-handling.js`, `drift-boost.js`, `goods-as-items.js`, `bump-and-spin.js` and `rival-shoppers.js` each own one part. Rivals use the same handling as the player.
- `game/src/circuits/` holds the tracks, sixteen of them as short plans that `track-factory.js` builds, and `tests/track-gate.test.mjs` races every one both ways; `game/src/scenery/` what each is dressed with, `cart-models.js` and `goods-models.js` the toys. `halftone-print.js` prints every lit surface in two inks.
- Speeds, weights, prices, drift tiers and rivals are all tuned in `tuning.js`.

```sh
node --test "tests/*.test.mjs"                                    # rules, goods conservation, goals, saves
node tests/race-balance.mjs 20                                   # who wins, over 160 seeded races
node tests/play-in-chrome.mjs game out "FRESH HALL"              # a full race in real Chrome with real keys
```

The four screenshots are frames of real seeded races. `?replay=cover`, `grid`, `melon` and `finish` on the game page run the same seeded race again, with a scripted shopper at the wheel, and stop on the same frame.

## Credits & Third-Party Licenses

- **Three.js** (`0.170.0`, `game/vendor/three.module.min.js`) — MIT License, [full text](game/licences/three-js-mit.txt).
- **Bowlby One** (`game/fonts/bowlby-one-latin-400.woff2`) — SIL Open Font License 1.1, [full text](game/licences/bowlby-one-ofl.txt).
- **Barlow Condensed** (`game/fonts/barlow-condensed-latin-700.woff2`, `800.woff2`) — SIL Open Font License 1.1, [full text](game/licences/barlow-condensed-ofl.txt).
- **IBM Plex Mono** (`game/fonts/ibm-plex-mono-latin-600.woff2`) — SIL Open Font License 1.1, [full text](game/licences/ibm-plex-mono-ofl.txt).
- All game code, 3D procedural models, track geometry, 1970s print UI, and synthesized Web Audio are original works created for this competition.

## Disclosure

The game concept, core rules, and 24-hour schedule were brainstormed beforehand by the entrant with an AI assistant; all source code, assets, tests, and screenshots in this repository were authored from scratch after competition opening.

---

<sub>Entered on [make.fun](https://make.fun/?ref=tg1rnqta&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
