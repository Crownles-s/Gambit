// Capture the original bytes, even when a corrupt save cannot be parsed.
// Removing entries first lets an equally sized restore work near quota.
export function replaceEntries(store, entries) {
  const old = new Map();
  for (const [key, value] of entries) {
    const raw = store.getItem(key);
    if (raw !== value) old.set(key, raw);
  }
  function rollback() {
    for (const key of old.keys()) store.removeItem(key);
    for (const [key, raw] of old) if (raw !== null) store.setItem(key, raw);
  }
  try {
    for (const key of old.keys()) store.removeItem(key);
    for (const key of old.keys()) {
      const raw = entries.get(key);
      if (raw !== null) store.setItem(key, raw);
      if (store.getItem(key) !== raw)
        throw Error("Storage verification failed");
    }
  } catch (error) {
    rollback();
    throw error;
  }
  return rollback;
}

// Each model write is atomic in localStorage. Keep the old active model until
// the rollback point and choice have both been saved.
export function saveNetwork(store, candidate, previous, choice = "local", checkpoints) {
  const updates = new Map();
  if (checkpoints !== undefined)
    updates.set("vg-tree-checkpoints", checkpoints.length ? JSON.stringify(checkpoints) : null);
  if (previous !== undefined)
    updates.set(
      "vg-tree-revert",
      previous === null ? null : JSON.stringify(previous),
    );
  updates.set("vg-tree-choice", JSON.stringify(choice));
  const bytes = candidate ? JSON.stringify(candidate) : null;
  let undo;
  try {
    undo = replaceEntries(store, updates);
    if (bytes === null) store.removeItem("vg-tree");
    else store.setItem("vg-tree", bytes);
    return true;
  } catch {
    undo?.();
    return false;
  }
}
