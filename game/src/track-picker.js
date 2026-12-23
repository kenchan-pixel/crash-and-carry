// Picking a track on the title page: four department tabs, and the five printed maps of the open one.

import { DEPARTMENTS } from './circuits/departments.js';
import { CIRCUIT_LIST } from './circuits/index.js';
import { trackMap } from './track-map.js';

const trackOf = (circuitId) => CIRCUIT_LIST.find(({ id }) => id === circuitId);

const departmentTab = ({ id, name, aisle, ink, lettering }) =>
  `<button type="button" class="department-tab" data-department="${id}" style="--dept:${ink};--dept-lettering:${lettering}"><i>AISLE ${aisle}</i><b>${name}</b></button>`;

const mapCard = ({ id, name, lengthM }) =>
  `<button type="button" class="map-card" data-track="${id}">${trackMap(id, 120, 84)}<b>${name}</b><span>${lengthM} M</span></button>`;

export const TRACK_PICKER = `
  <div class="department-tabs" data-part="tabs">${DEPARTMENTS.map(departmentTab).join('')}</div>
  <div class="map-tray" data-part="tray"><div class="map-row" data-part="maps"></div></div>`;

export function createTrackPicker({ tabs, tray, maps, question }, onPick) {
  let openDepartment = null;

  function show(circuitId) {
    const track = trackOf(circuitId);
    if (track.departmentId !== openDepartment) {
      openDepartment = track.departmentId;
      const { ink } = DEPARTMENTS.find(({ id }) => id === openDepartment);
      tray.style.setProperty('--dept', ink);
      maps.innerHTML = CIRCUIT_LIST.filter(({ departmentId }) => departmentId === openDepartment).map(mapCard).join('');
    }
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', tab.dataset.department === openDepartment);
    for (const card of maps.children) card.setAttribute('aria-pressed', card.dataset.track === circuitId);
    question.textContent = track.question;
  }

  tabs.addEventListener('click', ({ target }) => {
    const tab = target.closest('[data-department]');
    if (tab && tab.dataset.department !== openDepartment) onPick(tab.dataset.department); // its first track has the same id
  });
  maps.addEventListener('click', ({ target }) => {
    const card = target.closest('[data-track]');
    if (card) onPick(card.dataset.track);
  });

  return { show };
}
