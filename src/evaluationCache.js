// Per worker, across moves. Only cache the fixed neural branches. Player
// preferences, trained heads, repetition and clock state are evaluated afresh.
export class EvaluationCache {
  constructor(limit = 4096) {
    this.limit = limit;
    this.entries = new Map();
  }
  read(key, field, compute) {
    let entry = this.entries.get(key);
    if (!entry) {
      if (this.entries.size >= this.limit)
        this.entries.delete(this.entries.keys().next().value);
      entry = {};
      this.entries.set(key, entry);
    }
    return entry[field] ??= compute();
  }
  spatial(board) {
    return this.entries.get(board.hash())?.spatial;
  }
}

export const evaluations = new EvaluationCache();
