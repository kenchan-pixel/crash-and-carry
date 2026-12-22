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

export function clockTime(seconds) {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  return `${minutes}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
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
