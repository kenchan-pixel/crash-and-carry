// Player settings: volumes, steering, print quality, reduced motion, automatic push-start and the keys.

import { cleanBindings } from './key-bindings.js';
import { createSaveSlot, savedNumber } from './save-slot.js';
import { cleanSteering } from './steering-feel.js';

export const SETTINGS_KEY = 'crash_and_carry_settings_v1';
export const QUALITY_LEVELS = Object.freeze(['low', 'medium', 'high']);

function cleanVolume(value, usual) {
  const volume = savedNumber(value ?? usual);
  return Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : usual;
}

export function cleanSettings(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  return {
    musicVolume: cleanVolume(saved.musicVolume, 0.55),
    sfxVolume: cleanVolume(saved.sfxVolume, 0.8),
    announceVolume: cleanVolume(saved.announceVolume, 0.85),
    steering: cleanSteering(saved.steering),
    reducedMotion: Boolean(saved.reducedMotion),
    quality: QUALITY_LEVELS.includes(saved.quality) ? saved.quality : 'high',
    autoPush: Boolean(saved.autoPush),
    keys: cleanBindings(saved.keys),
  };
}

export function createPlayerSettings({ onChange, openStorage }) {
  const slot = createSaveSlot(SETTINGS_KEY, cleanSettings, openStorage);
  let settings = slot.load();

  function change(changes) {
    settings = slot.store({ ...settings, ...changes });
    onChange({ ...settings });
  }

  return { get: () => ({ ...settings }), change };
}
