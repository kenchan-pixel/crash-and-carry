// The keys section of the settings card: press a control, then press its new key.

import { CONTROLS, bindKey, keyName, usualBindings } from './key-bindings.js';
import { print } from './price-lettering.js';

const INVITATION = 'PRESS A CONTROL, THEN ITS NEW KEY';

export function keySettingsHtml() {
  const buttons = CONTROLS.map(({ id, label }) => `<button type="button" class="key-choice" data-control="${id}"><span>${label}</span><kbd></kbd></button>`);
  return `
    <div class="key-settings">
      <div class="key-settings-head"><span role="status" data-part="keyNote">${INVITATION}</span><button type="button" class="option-btn" data-part="usualKeys">USUAL KEYS</button></div>
      <div class="key-choices">${buttons.join('')}</div>
    </div>`;
}

export function wireKeySettings(card, playerSettings) {
  const note = card.querySelector('[data-part="keyNote"]');
  const choices = [...card.querySelectorAll('[data-control]')];
  let waiting = null; // the button whose new key is being asked for

  function showKeys() {
    const { keys } = playerSettings.get();
    for (const choice of choices) {
      const isWaiting = choice === waiting;
      choice.classList.toggle('is-waiting', isWaiting);
      print(choice.querySelector('kbd'), isWaiting ? 'PRESS A KEY' : keyName(keys[choice.dataset.control][0]));
    }
  }

  function askForKey(choice) {
    waiting = choice;
    print(note, choice ? 'PRESS THE NEW KEY, OR ESC TO KEEP IT' : INVITATION);
    showKeys();
  }

  function takeKey(event) {
    event.preventDefault();
    event.stopPropagation(); // the menus must not walk or close on it
    if (event.repeat) return;
    const { control } = waiting.dataset;
    askForKey(null);
    if (event.code === 'Escape') return;
    const result = bindKey(playerSettings.get().keys, control, event.code);
    playerSettings.change({ keys: result.bindings });
    print(note, result.note);
    showKeys();
  }

  for (const choice of choices) {
    let swallowKeyUp = false;
    choice.addEventListener('click', () => {
      choice.focus();
      askForKey(waiting === choice ? null : choice);
    });
    choice.addEventListener('keydown', (event) => {
      if (waiting !== choice) return;
      swallowKeyUp = true;
      takeKey(event);
    });
    // Letting go of Space or Enter would press the button again
    choice.addEventListener('keyup', (event) => {
      if (swallowKeyUp) event.preventDefault();
      swallowKeyUp = false;
    });
    choice.addEventListener('blur', () => { if (waiting === choice) askForKey(null); });
  }
  card.querySelector('[data-part="usualKeys"]').addEventListener('click', () => {
    askForKey(null);
    playerSettings.change({ keys: usualBindings() });
    print(note, 'ALL KEYS ARE BACK TO USUAL');
    showKeys();
  });
  showKeys();
}
