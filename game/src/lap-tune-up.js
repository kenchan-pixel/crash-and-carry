// Every time a cart passes the checkout the store tunes it up for the next lap: a little more top speed and one
// more boost in the bottle. The same for all eight, so a race only gets faster.

import { addFizz } from './fizz-boost.js';
import { TUNE_UP } from './physics-tuning.js';

export const tuneUpOf = (lap = 1) => 1 + TUNE_UP.topSpeed * Math.min(TUNE_UP.most, Math.max(0, lap - 1));

export const fillUpAtTheLine = (racer) => addFizz(racer, TUNE_UP.fizz);
