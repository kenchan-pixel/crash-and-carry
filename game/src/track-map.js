// Prints a track the way the store's wall map shows it: the road as one bold loop, seen from above, upright.

import { createCircuit } from './circuits/index.js';
import { departmentOf } from './circuits/departments.js';
import { expressLanesOf } from './express-lane.js';

const MARGIN = 9; // room for half the road and the ends of the checkout line
const LINE_REACH = 9.5;

const printed = new Map();

// `width` and `height` are the proportions of the paper it is printed on; ink keeps its thickness on every map.
export function trackMap(circuitId, width, height) {
  const key = `${circuitId} ${width} ${height}`;
  if (!printed.has(key)) printed.set(key, drawMap(createCircuit(circuitId), width, height));
  return printed.get(key);
}

function drawMap(circuit, width, height) {
  const { samples } = circuit.spline;
  // The hall's x runs to the left of someone facing up the map.
  const across = samples.map(({ x }) => -x);
  const down = samples.map(({ z }) => -z);
  const [left, right, top, bottom] = [Math.min(...across), Math.max(...across), Math.min(...down), Math.max(...down)];
  const scale = Math.min((width - MARGIN * 2) / (right - left), (height - MARGIN * 2) / (bottom - top));
  const place = ({ x, z }) => [width / 2 + (-x - (left + right) / 2) * scale, height / 2 + (-z - (top + bottom) / 2) * scale];
  const path = (points) => `M${points.map((point) => place(point).map((n) => n.toFixed(1)).join(' ')).join('L')}`;

  const loop = `${path(samples)}Z`;
  const lanes = expressLanesOf(circuit).map((lane) => path([lane.entryPos, lane.midPos, lane.exitPos])).join('');
  const line = path([-LINE_REACH, LINE_REACH].map((side) => circuit.spline.pointAt(0, side / scale)));
  return `<svg class="track-map" viewBox="0 0 ${width} ${height}" aria-hidden="true" style="--road:${departmentOf(circuit.departmentId).ink}">
      <path class="map-inside" d="${loop}"/><path class="map-express" d="${lanes}"/>
      <path class="map-kerb" d="${loop}"/><path class="map-road" d="${loop}"/>
      <path class="map-line" d="${line}"/><path class="map-line-paper" d="${line}"/>
    </svg>`;
}
