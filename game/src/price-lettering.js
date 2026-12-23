// How places, prices and multipliers are written on every card in the store.

export function ordinalSuffix(place) {
  const lastTwo = place % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'TH';
  return { 1: 'ST', 2: 'ND', 3: 'RD' }[place % 10] ?? 'TH';
}

export function ordinal(place) {
  return `${place}${ordinalSuffix(place)}`;
}

export function dollars(amount) {
  return `$${Math.max(0, Math.round(amount))}`;
}

export function times(multiplier) {
  return `×${Number(multiplier.toFixed(2))}`;
}

// 91.216 -> 1:31.22
export function stopwatch(seconds, decimals = 2) {
  const unit = 10 ** decimals;
  const parts = Math.round(seconds * unit);
  const minutes = Math.floor(parts / (60 * unit));
  return `${minutes}:${((parts % (60 * unit)) / unit).toFixed(decimals).padStart(decimals + 3, '0')}`;
}

export function clockTime(seconds) {
  return stopwatch(seconds, 1);
}

// THE TWINS -> TWINS, COUPON NAN -> NAN: names that fit a narrow column.
export function shortName(name) {
  return name.replace(/^(THE|COUPON|MR) /, '');
}

// Writes only when the words change, so cards can be refreshed every frame for free.
export function print(element, text) {
  const next = String(text);
  if (element.textContent !== next) element.textContent = next;
}

export function findParts(root) {
  const parts = {};
  for (const element of root.querySelectorAll('[data-part]')) parts[element.dataset.part] = element;
  return parts;
}
