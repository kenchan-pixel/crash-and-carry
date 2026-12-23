// The four departments of the store. Every track belongs to one, and takes its looks, hazards and rules from it.

import { CLOSING_BELL, FRESH_HALL, FROZEN_VAULT, LOADING_BAY, PALETTE } from '../tuning.js';

const describe = (rules, aisle, hazard, ink, lettering) =>
  Object.freeze({ id: rules.id, name: rules.name, aisle, hazard, ink, lettering, rules });

export const DEPARTMENTS = Object.freeze([
  describe(FRESH_HALL, 1, 'MELON PYRAMIDS', PALETTE.orange, PALETTE.paper),
  describe(FROZEN_VAULT, 2, 'ICE + MIST', PALETTE.teal, PALETTE.paper),
  describe(LOADING_BAY, 3, 'FORKLIFTS + BELTS', PALETTE.mustard, PALETTE.ink),
  describe(CLOSING_BELL, 4, 'SHUTTERS', PALETTE.tomato, PALETTE.paper),
]);

export const departmentOf = (departmentId) => DEPARTMENTS.find(({ id }) => id === departmentId) ?? DEPARTMENTS[0];
