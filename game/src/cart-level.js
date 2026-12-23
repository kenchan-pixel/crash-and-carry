// How far a cart has come: the levels of all its parts together, and whether its stamps buy another one.

import { MAX_UPGRADE_LEVEL, getStampCardView } from './stamp-card.js';

export function cartLevel({ upgrades }) {
  return Object.values(upgrades).reduce((sum, level) => sum + level, 0);
}

export const isFullyUpgraded = ({ upgrades }) => Object.values(upgrades).every((level) => level >= MAX_UPGRADE_LEVEL);

// Full rows of stamps on this cart that have not been turned into a part yet.
export function upgradesReady(cart) {
  return isFullyUpgraded(cart) ? 0 : getStampCardView(cart).readyCount;
}
