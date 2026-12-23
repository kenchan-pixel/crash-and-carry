// Starting grid countdown: 3 chimes then GO, with beat-synced push-start input for every shopper.

import { answerBeat, beginStartRun, stepPushRun, tapAlong } from './push-start.js';
import { SIM } from './physics-tuning.js';

const RIVAL_BEAT_WINDOW = 0.33; // of their own jitter a rival may be off and still hit the beat

// Everybody answers a beat of the countdown: rivals as well as they can, the player with the keys.
function soundBeat(state, beat, playerInput) {
  const { player: { id }, eventsQueue } = state;
  eventsQueue.push({ type: 'push-beat', racerId: id, isPlayer: true, step: beat + 1, total: SIM.countdownBeeps + 1 });
  for (const racer of state.racers) {
    if (!racer.isPlayer) eventsQueue.push(answerBeat(racer, beat, state.rng.next() < 1 - racer.aiPushJitter / RIVAL_BEAT_WINDOW));
    else if (playerInput.autoPush && beat < SIM.countdownBeeps) eventsQueue.push(answerBeat(racer, beat, true));
  }
}

export function stepGridCountdown(state, playerInput, dt) {
  state.gridTimer -= dt;
  const stepNum = Math.ceil(Math.max(0, state.gridTimer) / SIM.countdownBeepInterval);
  if (stepNum < state.lastBeepStep && stepNum > 0) {
    state.lastBeepStep = stepNum;
    state.eventsQueue.push({ type: 'countdown-beep', step: stepNum, isGo: false });
    soundBeat(state, SIM.countdownBeeps - stepNum, playerInput);
  }
  state.eventsQueue.push(...tapAlong(state.player, state.gridTimer, playerInput, state.player.gearMods));
  for (const racer of state.racers) stepPushRun(racer, { dt });
  if (state.gridTimer <= 0) {
    state.phase = 'racing';
    state.eventsQueue.push({ type: 'countdown-beep', step: 0, isGo: true });
    soundBeat(state, SIM.countdownBeeps, playerInput);
    for (const { push } of state.racers) beginStartRun(push);
  }
}
