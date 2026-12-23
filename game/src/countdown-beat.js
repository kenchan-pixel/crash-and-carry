// The drum beat of the countdown as plain numbers: which beat has sounded and how long ago, how far the next one
// is, how the big number moves in between, and what to say about a tap. No screen and no sound in here.

const ANSWER_SEC = 0.6; // shorter than the gap between two beats, so every beat starts with a clean slate
const SETTLED_SEC = 0.22;
const TEAR_SEC = 0.32;
const GO_LEAVES_SEC = 0.5; // the doors are open: GO! gets out of the way of the race

// The prompt counts to the beat that waits for a tap, and that one may already be over (a late tap still counts)
// or skip ahead (an early tap counted). The number on the screen follows the drum alone.
export function readBeat({ beats, toGoSec, beatGapSec }) {
  const beatsLeft = Math.ceil(Math.max(0, toGoSec) / beatGapSec);
  const beat = Math.max(-1, beats - beatsLeft); // -1 before the first one, `beats` is GO
  return {
    beat,
    toGoSec,
    sinceSec: beat < 0 ? 0 : (beats - beat) * beatGapSec - toGoSec,
    toNextSec: beat >= beats ? Infinity : toGoSec - (beats - beat - 1) * beatGapSec,
  };
}

// Straight lines between [second, value] marks.
function along(marks, sec) {
  const next = marks.findIndex(([at]) => at > sec);
  if (next < 0) return marks.at(-1)[1];
  if (next === 0) return marks[0][1];
  const [[fromSec, from], [toSec, to]] = [marks[next - 1], marks[next]];
  return from + ((to - from) * (sec - fromSec)) / (toSec - fromSec);
}

const SLAM = [[0, 1.75], [0.055, 0.88], [0.12, 1.07], [SETTLED_SEC, 1]];
const NUDGE = [[0, 1], [0.05, 1.07], [0.2, 1]];

// Biggest on the very beat, too small a moment later, then at rest.
export const slamSize = (sinceSec) => along(SLAM, sinceSec);
export const nudgeSize = (sinceSec) => along(NUDGE, sinceSec);

// Which number is being torn away and how far along that is, from 0 to 1. Every number goes when the next one lands;
// GO! has no next one and goes by itself.
export function readTear({ beat, sinceSec }, beats) {
  if (beat >= beats && sinceSec >= GO_LEAVES_SEC) return { tornBeat: beats, share: Math.min(1, (sinceSec - GO_LEAVES_SEC) / TEAR_SEC) };
  return { tornBeat: beat - 1, share: beat < 0 ? 1 : Math.min(1, sinceSec / TEAR_SEC) };
}

// 1 a whole beat ahead, 0 exactly on the beat.
export const ringShare = (toNextSec, beatGapSec) => Math.max(0, Math.min(1, toNextSec / beatGapSec));

// The soft ticks between the beats, and one a whole beat before the first number, so that the tempo is heard
// before it matters. Given the seconds to GO on the last frame and on this one.
export function tickBetween(beforeSec, nowSec, { beats, beatGapSec }) {
  const half = beatGapSec / 2;
  const countIn = (beats + 1) * 2;
  for (let step = 1; step <= countIn; step++) {
    if (beforeSec <= step * half || nowSec > step * half) continue;
    if (step === countIn) return 'count-in';
    if (step % 2 === 1) return 'off-beat';
  }
  return null;
}

// Remembers the last answer to a beat for as long as it stays on the screen.
export function createAnswerBook() {
  let answer = null;
  let before = null;

  function noteAnswers(push, { toGoSec, sinceSec, toNextSec, beat }) {
    const say = (word, forBeat) => { answer = { word, beat: forBeat, isGood: word === 'GOOD', atSec: toGoSec }; };
    const isNewTap = push.tapAgoSec < before.tapAgoSec;
    const changed = push.done.findIndex((mark, i) => mark && mark !== before.done[i]);
    if (changed >= 0 && push.done[changed] === 'good') say('GOOD', changed);
    // Too soon was said already; no need to call the same beat late as well
    else if (changed >= 0 && !(answer?.word === 'EARLY' && answer.beat === changed)) say('LATE', changed);
    else if (isNewTap) say(beat >= 0 && sinceSec < toNextSec ? 'LATE' : 'EARLY', push.current);
  }

  return {
    read(push) {
      if (!push) {
        answer = before = null;
        return null;
      }
      const now = readBeat(push);
      if (before && now.toGoSec > before.toGoSec) answer = before = null; // another race
      if (before) noteAnswers(push, now);
      before = { toGoSec: now.toGoSec, done: [...push.done], tapAgoSec: push.tapAgoSec };
      if (!answer || answer.atSec - now.toGoSec > ANSWER_SEC) return null;
      return { ...answer, agoSec: answer.atSec - now.toGoSec };
    },
  };
}
