// Small movements of the paper cards: one-off pops and flashes, and figures that count instead of jumping.

const isStill = () => document.body.classList.contains('reduced-motion');

// Returns the running animation, or null for players who asked for less motion.
export function play(element, keyframes, ms, easing = 'ease-out', delay = 0) {
  return isStill() ? null : element.animate(keyframes, { duration: ms, easing, delay, fill: 'backwards' });
}

export function pop(element, size = 1.3, ms = 320) {
  play(element, [{ scale: 1 }, { scale: size, offset: 0.3 }, { scale: 0.94, offset: 0.7 }, { scale: 1 }], ms);
}

export function shake(element, ms = 260) {
  play(element, [{ translate: 0 }, { translate: '-0.5rem' }, { translate: '0.5rem' }, { translate: '-0.3rem' }, { translate: 0 }], ms);
}

const COUNT_EASE_SEC = 0.13;

// Returns the figure to print now. The first one, and any after a reset, is printed at once.
export function createCountUp() {
  let shown = null;
  return {
    reset: () => { shown = null; },
    towards(target, dt) {
      const missing = target - shown;
      if (shown === null || Math.abs(missing) < 1 || isStill()) shown = target;
      else shown += missing * (1 - Math.exp(-dt / COUNT_EASE_SEC));
      return Math.round(shown);
    },
  };
}
