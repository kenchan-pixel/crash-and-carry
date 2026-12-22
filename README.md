# crash-and-carry

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kenchan-pixel/crash-and-carry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kenchan-pixel/crash-and-carry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**CRASH & CARRY: Buy One, Get Wrecked** is an offline 3D supermarket shopping-cart kart racer set on the final closing night of STACKLEBY, rendered as a 1970s discount circular come to life. Race 7 rivals across 3 laps, scoop groceries that physically stack above your rear basket (slowing speed, acceleration, and steering), throw any item as a comeback weapon at the cost of its score, dive into the weight-gated EXPRESS lane (<= 8 load), and multiply what remains at checkout (`TOTAL DUE = GOODS x TIME MULTIPLIER`, with `x5` for 1st across and `x3` dropping `0.5/s` to `x1` for everyone else).

## Run it

```sh
node serve.ts
```

Then open `http://localhost:8080` in desktop Chrome. To build the make.fun submission output locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Credits & Third-Party Licenses

- **Three.js** (`0.170.0`, `game/vendor/three.module.min.js`) — MIT License.
- **Bowlby One** (`game/fonts/bowlby-one-latin-400.woff2`) — SIL Open Font License 1.1.
- **Barlow Condensed** (`game/fonts/barlow-condensed-latin-700.woff2`, `800.woff2`) — SIL Open Font License 1.1.
- **IBM Plex Mono** (`game/fonts/ibm-plex-mono-latin-600.woff2`) — SIL Open Font License 1.1.
- All game code, 3D procedural models, track geometry, 1970s print UI, and synthesized Web Audio are original works created for this competition.

## Disclosure

The game concept, core rules, and 24-hour schedule were brainstormed beforehand by the entrant with an AI assistant; all source code, assets, tests, and screenshots in this repository were authored from scratch after competition opening.

---

<sub>Entered on [make.fun](https://make.fun/?ref=tg1rnqta&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
