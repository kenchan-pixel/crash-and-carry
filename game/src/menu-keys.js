// Arrow keys and WASD walk through the buttons of a menu; sliders keep left and right to themselves.

const STEPS = { ArrowDown: 1, KeyS: 1, ArrowRight: 1, KeyD: 1, ArrowUp: -1, KeyW: -1, ArrowLeft: -1, KeyA: -1 };
const SLIDER_KEYS = new Set(['ArrowLeft', 'ArrowRight']);

export function walkMenu(menu, event) {
  const step = STEPS[event.code];
  const focused = document.activeElement;
  if (!step || (focused?.type === 'range' && SLIDER_KEYS.has(event.code))) return;
  event.preventDefault();
  const stops = [...menu.querySelectorAll('button:not(:disabled), input')].filter((stop) => stop.offsetParent);
  const at = stops.indexOf(focused);
  stops[at < 0 ? 0 : (at + step + stops.length) % stops.length]?.focus();
}
