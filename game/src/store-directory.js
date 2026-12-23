// STORE DIRECTORY: the wall map by the entrance, every track of the store on one sheet, a row per department.

import { DEPARTMENTS } from './circuits/departments.js';
import { CIRCUIT_LIST } from './circuits/index.js';
import { trackMap } from './track-map.js';

function mapTile({ id, name, lengthM }, here) {
  return `<button type="button" class="directory-tile" data-track="${id}"${id === here ? ' aria-current="true"' : ''}>
      ${trackMap(id, 130, 140)}<span class="tile-words"><b>${name.replace(/( |(?<=-))/g, '<br>')}</b><i>${lengthM} M</i></span>
      ${id === here ? '<em>YOU ARE HERE</em>' : ''}
    </button>`;
}

// One Cup runs at a time, so the button says when it would begin a new one.
function cupButton(id, cup) {
  const isRunning = cup.active && !cup.finished;
  const label = !isRunning ? '5-RACE CUP' : cup.cupId === id ? `CUP: RACE ${cup.raceIndex + 1}` : 'NEW CUP';
  return `<button type="button" class="directory-cup" data-cup="${id}">${label}</button>`;
}

function departmentRow({ id, name, aisle, hazard, ink, lettering }, here, cup) {
  const tracks = CIRCUIT_LIST.filter(({ departmentId }) => departmentId === id);
  return `<section class="directory-row" style="--dept:${ink};--dept-lettering:${lettering}" aria-label="${name}">
      <div class="directory-label"><h2><small>AISLE ${aisle}</small>${name}<small>${hazard}</small></h2>${cupButton(id, cup)}</div>
      ${tracks.map((track) => mapTile(track, here)).join('')}
    </section>`;
}

export const storeDirectoryCard = {
  title: 'STORE DIRECTORY',
  fullPage: true,
  html({ circuitId, progress }) {
    const metres = CIRCUIT_LIST.reduce((sum, { lengthM }) => sum + lengthM, 0);
    return `
      <header class="directory-head">
        <h1>STORE DIRECTORY</h1>
        <p><b>${CIRCUIT_LIST.length} TRACKS</b><span>${DEPARTMENTS.length} DEPARTMENTS · ${(metres / 1000).toFixed(1)} KM OF AISLES</span><span>EVERY ONE ALSO RACED IN REVERSE</span></p>
      </header>
      ${DEPARTMENTS.map((department) => departmentRow(department, circuitId, progress.cup)).join('')}`;
  },
  wire(page, { onPickTrack, onPlayCup }) {
    for (const button of page.querySelectorAll('[data-cup]')) {
      button.addEventListener('click', () => onPlayCup(button.dataset.cup));
    }
    for (const tile of page.querySelectorAll('[data-track]')) {
      tile.addEventListener('click', () => onPickTrack(tile.dataset.track));
    }
  },
};
