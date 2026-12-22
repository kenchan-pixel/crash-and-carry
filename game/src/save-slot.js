// One saved record in localStorage. A damaged record resets only itself; a record that could not
// be read is never written over, and the game then keeps it in memory for this visit.

const browserStorage = () => window.localStorage;

// Storage that forgets everything when the page closes, for replays: they must not touch real progress.
export function createForgetfulStorage() {
  const records = new Map();
  const storage = {
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, text) => void records.set(key, text),
  };
  return () => storage;
}

export function createSaveSlot(key, clean, openStorage = browserStorage) {
  let current = clean(null);
  let hasReadStorage = false;
  let isOnlyInMemory = false;

  function load() {
    if (isOnlyInMemory) return clean(current);
    let text;
    try {
      text = openStorage().getItem(key);
      hasReadStorage = true;
    } catch {
      return clean(current);
    }
    try {
      current = clean(JSON.parse(text));
    } catch {
      current = clean(null);
    }
    return clean(current);
  }

  function store(record) {
    current = clean(record);
    isOnlyInMemory = true;
    if (hasReadStorage) {
      try {
        openStorage().setItem(key, JSON.stringify(current));
        isOnlyInMemory = false;
      } catch {
        // Storage is full or was switched off: the record stays in memory.
      }
    }
    return clean(current);
  }

  return { load, store, isKeptAfterVisit: () => hasReadStorage && !isOnlyInMemory };
}
