// Pause menu: a BACK IN 5 MINUTES card hung over the aisle.

import { print } from './price-lettering.js';
import { isTouchDevice } from './touch-controls.js';

export function createPauseMenu(root, { onResume, onRestart, onOpenCard, onLeave, keyFor }) {
  root.innerHTML = `
    <div class="counter" role="dialog" aria-label="PAUSED">
      <div class="counter-card counter-card--narrow paper-card">
        <div class="counter-title counter-title--orange">AISLE PAUSED</div>
        <button type="button" class="print-btn print-btn--primary" data-action="resume"></button>
        <button type="button" class="print-btn" data-action="restart"></button>
        <button type="button" class="print-btn" data-action="settings">SETTINGS</button>
        <button type="button" class="print-btn" data-action="howToPlay">HOW TO PLAY</button>
        <button type="button" class="print-btn print-btn--teal" data-action="leave">LEAVE THE STORE</button>
      </div>
    </div>`;
  const button = (action) => root.querySelector(`[data-action="${action}"]`);
  button('resume').addEventListener('click', onResume);
  button('restart').addEventListener('click', onRestart);
  button('settings').addEventListener('click', () => onOpenCard('settings'));
  button('howToPlay').addEventListener('click', () => onOpenCard('howToPlay'));
  button('leave').addEventListener('click', onLeave);

  function showKeys() {
    const hint = (control) => (isTouchDevice ? '' : ` [${keyFor(control)}]`);
    print(button('resume'), `RESUME${hint('pause')}`);
    print(button('restart'), `RESTART RACE${hint('restart')}`);
  }

  return {
    showKeys,
    show() {
      showKeys();
      root.hidden = false;
      button('resume').focus();
    },
    hide: () => { root.hidden = true; },
  };
}
