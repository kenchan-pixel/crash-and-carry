# crash-and-carry

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kenchan-pixel/crash-and-carry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kenchan-pixel/crash-and-carry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**CRASH & CARRY: Buy One, Get Wrecked** is a 3D kart racer in shopping carts, set on closing night at a 1970s supermarket and drawn like its discount flyer. It runs in the browser, offline, with no build step.

**Play it:** https://kenchan-pixel.github.io/crash-and-carry/game/ (keyboard, gamepad, or phone in landscape)

![Last lap, fourth of eight: Kit drifts through Fork It Over past Olga, who has just been spun out and dropped two goods, while a frozen turkey comes up from behind; crossing the line first would still win the race](screenshots/01-drift-past-a-spun-rival.jpg)

## One rule runs the race

Every good in your cart is money, weight and ammunition at once.

- **Grab it** from the rows across the aisle, dearest nearest the shelf, and it stacks up behind you. More load means a lower top speed, slower pickup and wider turns.
- **Throw it** with E and it leaves your bill: melons roll and spin a rival, soda boosts, oil slicks, a TV blocks one hit, toilet roll slows whoever follows, frozen turkey goes through two carts, flour leaves a cloud that slows, a vacuum cleaner pulls in goods from half the aisle for three seconds.
- **Check out** and what is left is multiplied. First across gets x5. Everyone else starts at x3 and loses 0.5 every second.

The next good up says what it does, and every hit says who hit whom and what fell out. A ram only shoves, in both directions: goods fall out of a cart when somebody **throws** something at it, never from a bump.

So the leader is slow and rich, and the chaser is light and armed. A card on screen always says how you stand at the till and, while there is one, the way to win from where you are: grab $78 more, or cross the line first.

## The gate everybody wants open

Every track has at least one EXPRESS shortcut with a gate across it, and two ways past the gate:

- **8 load or less**: the ramp throws you over it. Tap drift in the air for a stunt and land into a boost.
- **14 load or more, at speed**: you smash straight through. From then on the lane is **open to all eight carts for the rest of the race**, so the rich leader who takes it also hands it to the pack.

Rivals do both, and the minimap, the signs and the load bar show which one you are ready for.

| Eight carts on the grid | 14 load smashes the shortcut open | From eighth to first by 0.05 s |
| --- | --- | --- |
| ![Eight carts wait under the CHECKOUT arch in Loading Bay](screenshots/02-eight-carts-on-the-grid.jpg) | ![Kit bursts through the EXPRESS gate in Double Scoop while Ines jumps ahead](screenshots/03-heavy-cart-smashes-the-gate.jpg) | ![The till prints a winning receipt with an A grade in Fresh Hall](screenshots/04-first-across-receipt.jpg) |

## How a race goes

1. Three drum beats, then **push**: tap W on each beat and Space to hop on. A clean rhythm is a launch boost.
2. Three laps against seven shoppers, each with a line, a target load and a temper of their own.
3. Hold Space or Shift in a bend to **drift**. Three charge levels in three colours, three boost lengths. A thrown good spins you exactly once and drops part of your load, with a warning on screen before it reaches you.
4. Pass the checkout and the store tunes every cart up: a faster lap and one more boost in the bottle.
5. Cross the line and the till prints your receipt, line by line.

Four departments with five tracks each, all twenty also raced in reverse: Fresh Hall, Frozen Vault with its ice patches, Loading Bay with forklifts crossing and belts that roll big goods in, and Closing Bell where the shutters come down. The new tracks are drawn as things from the store: a fish, a fork, a door key. The STORE DIRECTORY on the title page shows them all.

- **Quick race**, a **five-race Cup** through the whole store, and one Cup per department.
- **Last Basket**: four laps, and the two lowest baskets go home after each of the first three. You are warned while there is still time to load up.
- **90 Second Spree**: no finish line. Every trip through the checkout rings your cart up and empties it; what is still in it at the end counts half.
- **Time Trial**: three laps alone against the ghost of your best run.

**My Cart**: all eight shoppers can be driven, and each cart keeps its own stamps. Six stamps buy the next level of wheels, basket, handlebar or bumper for that cart, on top of what its shopper does best (Olga spins shorter, Theo is faster, Nan holds more). Paint, flags and nose ornaments open up as you play.

**Records**: your best TOTAL DUE on every track is kept, each way round, and earns a grade from D to S (1200 and up) that is stamped on its map in the STORE DIRECTORY and on the title page.

Around them: twelve shopping list goals, and a goods album of 24 stamps with three prizes: chrome paint, an air horn and a gold receipt.

| Key | Does |
| --- | --- |
| W A S D or arrows | drive and steer; tap W on the beat to push off |
| Space or Shift | hop on at the start, then hold to drift |
| E or click | throw the top good; with S held, a melon or turkey rolls behind you |
| F | pop the bottle for a boost |
| Q or wheel | swap to another good |
| H | horn |
| R, Esc | restart, pause; a pause in mid-race ends with a 3-2-1 count |
| Gamepad | stick steers, A go, LT brake, RB drift, X boost, Y swap, B throw; it rumbles |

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

- `game/src/race-rules.js` steps the whole race 60 times a second from a seed, with no graphics in it. `cart-handling.js`, `drift-boost.js`, `smashed-gate.js`, `ramp-jump.js`, `goods-as-items.js`, `bump-and-spin.js` and `rival-shoppers.js` each own one part. Rivals use the same handling as the player.
- `game/src/circuits/` holds the tracks, sixteen of them as short plans that `track-factory.js` builds, and `tests/track-gate.test.mjs` races every one both ways; `game/src/scenery/` what each is dressed with, `cart-models.js` and `goods-models.js` the toys. `halftone-print.js` prints every lit surface in two inks.
- Speeds, weights, prices, drift tiers and rivals are all tuned in `tuning.js`.

```sh
node --test "tests/*.test.mjs"                                    # rules, goods conservation, goals, saves
node tests/race-balance.mjs 20                                   # who wins, over 160 seeded races
node tests/play-in-chrome.mjs game out "FRESH HALL"              # a full race in real Chrome with real keys
```

The four screenshots are frames of real seeded races. `?replay=cover`, `grid`, `smash` and `finish` on the game page run the same seeded race again, with a scripted shopper at the wheel, and stop on the same frame.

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
