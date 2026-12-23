// Settings card: steering, three volume sliders, print quality, two switches and, on keyboards, the keys.

import { keySettingsHtml, wireKeySettings } from './key-settings.js';
import { QUALITY_LEVELS } from './player-settings.js';
import { print } from './price-lettering.js';
import { STEERING } from './steering-feel.js';
import { isTouchDevice } from './touch-controls.js';

const VOLUMES = [['musicVolume', 'MUSIC'], ['sfxVolume', 'SOUND EFFECTS'], ['announceVolume', 'STORE ANNOUNCER']];
const SWITCHES = [['reducedMotion', 'REDUCED MOTION'], ['autoPush', 'AUTOMATIC PUSH-START']];

const percent = (share) => `${Math.round(share * 100)}%`;

export const settingsCard = {
  title: 'SETTINGS',

  html({ settings }) {
    const slider = (key, label, { min, max, step }) => `
      <label class="setting-row"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${settings[key]}" data-slider="${key}"><output>${percent(settings[key])}</output></label>`;
    const steering = slider('steering', 'STEERING<small>LESS: CALMER WHEEL, WIDER BENDS. MORE: QUICK AND SHARP.</small>', STEERING);
    const volumes = VOLUMES.map(([key, label]) => slider(key, label, { min: 0, max: 1, step: 0.05 }));
    const qualities = QUALITY_LEVELS.map((level) => `<button type="button" class="option-btn" data-quality="${level}">${level}</button>`);
    const switches = SWITCHES.map(([key, label]) => `
      <div class="setting-row"><span>${label}</span><button type="button" class="option-btn" data-switch="${key}"></button></div>`);
    return `${steering}${volumes.join('')}
      <div class="setting-row"><span>PRINT QUALITY</span><div class="option-row">${qualities.join('')}</div></div>
      ${switches.join('')}
      ${isTouchDevice ? '' : keySettingsHtml()}`;
  },

  wire(card, { playerSettings }) {
    if (!isTouchDevice) wireKeySettings(card, playerSettings);

    function showChoices() {
      const settings = playerSettings.get();
      for (const button of card.querySelectorAll('[data-quality]')) {
        button.setAttribute('aria-pressed', button.dataset.quality === settings.quality);
      }
      for (const button of card.querySelectorAll('[data-switch]')) {
        const on = settings[button.dataset.switch];
        button.setAttribute('aria-pressed', on);
        print(button, on ? 'ON' : 'OFF');
      }
    }

    card.addEventListener('input', ({ target }) => {
      playerSettings.change({ [target.dataset.slider]: Number(target.value) });
      print(target.nextElementSibling, percent(target.value));
    });
    card.addEventListener('click', ({ target }) => {
      const { quality, switch: key } = target.dataset;
      if (quality) playerSettings.change({ quality });
      if (key) playerSettings.change({ [key]: !playerSettings.get()[key] });
      showChoices();
    });
    showChoices();
  },
};
