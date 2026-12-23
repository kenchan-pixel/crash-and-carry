// Arrow keys and WASD walk through the buttons of a menu: left and right in reading order, up and down to the
// nearest button in the row above or below. Sliders keep left and right to themselves.

const STEPS = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1 };
const ROWS = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 };
const SLIDER_KEYS = new Set(['ArrowLeft', 'ArrowRight']);

function nearestInNextRow(stops, focused, down) {
  const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];
  const from = focused.getBoundingClientRect();
  const [x, y] = middle(from);
  let best = null;
  let bestDistance = Infinity;
  for (const stop of stops) {
    const box = stop.getBoundingClientRect();
    const isBeyond = down > 0 ? box.top >= from.bottom - 4 : box.bottom <= from.top + 4;
    if (!isBeyond) continue;
    const [toX, toY] = middle(box);
    const distance = Math.abs(toY - y) * 5 + Math.abs(toX - x);
    if (distance < bestDistance) [best, bestDistance] = [stop, distance];
  }
  return best;
}

export function walkMenu(menu, event) {
  const step = STEPS[event.code] ?? ROWS[event.code];
  const focused = document.activeElement;
  if (!step || (focused?.type === 'range' && SLIDER_KEYS.has(event.code))) return;
  event.preventDefault();
  const stops = [...menu.querySelectorAll('button:not(:disabled), input')].filter((stop) => stop.offsetParent);
  const at = stops.indexOf(focused);
  const inNextRow = at >= 0 && ROWS[event.code] ? nearestInNextRow(stops, focused, step) : null;
  (inNextRow ?? stops[at < 0 ? 0 : (at + step + stops.length) % stops.length])?.focus();
}
