// Which keys do what. Every control has a list of keys: the first one is printed on screen and can be
// changed in the settings, the rest are spares. No key ever does two things.

export const CONTROLS = Object.freeze([
  { id: 'drive', label: 'DRIVE / PUSH', usualKeys: ['KeyW', 'ArrowUp'] },
  { id: 'brake', label: 'BRAKE', usualKeys: ['KeyS', 'ArrowDown'] },
  { id: 'left', label: 'STEER LEFT', usualKeys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', label: 'STEER RIGHT', usualKeys: ['KeyD', 'ArrowRight'] },
  { id: 'drift', label: 'HOP ON / DRIFT', usualKeys: ['Space'] },
  { id: 'boost', label: 'BOOST', usualKeys: ['KeyF', 'ShiftLeft', 'ShiftRight'] },
  { id: 'throw', label: 'THROW', usualKeys: ['KeyE'] },
  { id: 'swap', label: 'SWAP', usualKeys: ['KeyQ', 'KeyC'] },
  { id: 'horn', label: 'HORN', usualKeys: ['KeyH'] },
  { id: 'pause', label: 'PAUSE', usualKeys: ['Escape', 'KeyP'] },
  { id: 'restart', label: 'RESTART', usualKeys: ['KeyR'] },
]);

// The keys a shopper may choose. Escape always pauses and leaves menus; Tab, F keys, Ctrl and the like belong
// to the browser or the operating system.
const FOR_BINDING = /^(Key[A-Z]|Digit\d|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter)|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Bracket(Left|Right)|Page(Up|Down)|Space|Enter|Backspace|Insert|Delete|Home|End|Semicolon|Quote|Comma|Period|Slash|Backslash|IntlBackslash|Minus|Equal|Backquote)$/;
const KEY_NAMES = {
  ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Escape: 'ESC', ShiftLeft: 'L SHIFT', ShiftRight: 'R SHIFT',
  Backspace: 'BACKSP', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', IntlBackslash: '\\',
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', PageUp: 'PG UP', PageDown: 'PG DN',
  NumpadAdd: 'NUM +', NumpadSubtract: 'NUM -', NumpadMultiply: 'NUM *', NumpadDivide: 'NUM /', NumpadDecimal: 'NUM .', NumpadEnter: 'NUM ENT',
};

export function keyName(code) {
  return KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
}

const labelOf = (id) => CONTROLS.find((control) => control.id === id).label;

export function usualBindings() {
  return Object.fromEntries(CONTROLS.map(({ id, usualKeys }) => [id, [...usualKeys]]));
}

// Keys for a control that did not exist yet when the save was made: its usual keys, also where another control
// only has them as a spare, or else the first letter nobody uses.
function keysForNewControl({ usualKeys }, bindings) {
  const isPrinted = (code) => Object.values(bindings).some(([first]) => first === code);
  const wanted = usualKeys.filter((code) => !isPrinted(code));
  for (const keys of Object.values(bindings)) {
    for (const code of wanted) if (keys.includes(code)) keys.splice(keys.indexOf(code), 1);
  }
  if (wanted.length > 0) return wanted;
  const taken = new Set(Object.values(bindings).flat());
  return [[...'FQCVXZGTBNM'].map((letter) => `Key${letter}`).find((code) => !taken.has(code))];
}

// Saved bindings are used only when every key is allowed, none is used twice and Escape still pauses.
export function cleanBindings(raw) {
  const seen = new Set();
  const saved = {};
  for (const { id } of CONTROLS) {
    const keys = Array.isArray(raw?.[id]) ? raw[id] : [];
    for (const code of keys) {
      const isAllowed = typeof code === 'string' && (FOR_BINDING.test(code) || (code === 'Escape' && id === 'pause'));
      if (!isAllowed || seen.has(code)) return usualBindings();
      seen.add(code);
    }
    if (keys.length > 0) saved[id] = [...keys];
  }
  if (!seen.has('Escape')) return usualBindings();
  for (const control of CONTROLS) if (!saved[control.id]) saved[control.id] = keysForNewControl(control, saved);
  return Object.fromEntries(CONTROLS.map(({ id }) => [id, saved[id]]));
}

export function controlOfKey(bindings, code) {
  return CONTROLS.find(({ id }) => bindings[id].includes(code))?.id ?? null;
}

// Makes `code` the first key of a control. When another control loses it, that control gets the replaced
// key in return. Answers { bindings, note }, the note being what to tell the shopper.
export function bindKey(bindings, id, code) {
  if (!FOR_BINDING.test(code)) return { bindings, note: `${keyName(code) || 'THAT KEY'} CANNOT BE USED` };
  const next = Object.fromEntries(Object.entries(bindings).map(([control, keys]) => [control, [...keys]]));
  const owner = controlOfKey(bindings, code);
  const [replaced] = bindings[id];
  if (owner === id) {
    next[id] = [code, ...bindings[id].filter((key) => key !== code)];
    return { bindings: next, note: `${labelOf(id)} IS NOW ${keyName(code)}` };
  }
  // Escape stays with pause for good, so it can neither be replaced nor given away
  const keepsEscape = replaced === 'Escape';
  next[id] = [code, ...bindings[id].slice(keepsEscape ? 0 : 1)];
  if (!owner) return { bindings: next, note: `${labelOf(id)} IS NOW ${keyName(code)}` };

  const at = bindings[owner].indexOf(code);
  next[owner].splice(at, 1, ...(keepsEscape ? [] : [replaced]));
  if (next[owner].length === 0) return { bindings, note: `${keyName(code)} IS THE ONLY KEY FOR ${labelOf(owner)}: MOVE THAT FIRST` };
  const swap = at === 0 ? `, ${labelOf(owner)} IS NOW ${keyName(next[owner][0])}` : '';
  return { bindings: next, note: `${labelOf(id)} IS NOW ${keyName(code)}${swap}` };
}
