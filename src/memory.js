// Include the halfmove clock because endgame move values can depend on it.
export const position = (game) => game.fen().split(" ").slice(0, 5).join(" ");
const capacity = 2048;
export class Lessons {
  constructor(rows) {
    this.records = new Map();
    if (Array.isArray(rows)) {
      for (const item of rows.slice(-capacity)) {
        if (
          typeof item?.fen === "string" &&
          item.fen.length < 110 &&
          /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(item.move) &&
          Number.isInteger(item.depth) &&
          Number.isFinite(item.nodes)
        )
          this.records.set(item.fen, item);
      }
    }
  }
  lookup(game) {
    const item = this.records.get(position(game));
    return item &&
      game.moves({ verbose: true }).some((m) => m.lan === item.move)
      ? item.move
      : null;
  }
  correction(game) {
    return this.records.get(position(game))?.correction ? this.lookup(game) : null;
  }
  learn(game, result) {
    const { move, depth, nodes, full } = result;
    if (depth < 4 || !game.moves({ verbose: true }).some((m) => m.lan === move))
      return false;
    return this.accept({
      fen: position(game),
      move,
      depth,
      nodes,
      full,
      correction: result.correction === true,
      replaces: result.replaces,
    });
  }
  accept({ fen, move, depth, nodes, full, correction = false, replaces }) {
    const old = this.records.get(fen);
    if (
      old?.correction &&
      !correction &&
      old.move !== move &&
      depth <= old.depth + 2
    )
      return false;
    correction = correction || !!(old?.correction && old.move === move);
    if (old && correction && !old.correction && old.move === move) {
      old.correction = true;
      return true;
    }
    if (
      old &&
      !(correction && replaces === old.move) &&
      !(
        correction &&
        !old.correction &&
        old.move !== move &&
        depth + 2 >= old.depth
      ) &&
      (old.depth > depth ||
        (old.depth === depth &&
          (old.full !== full ? old.full : old.nodes >= nodes)))
    )
      return false;
    this.records.delete(fen);
    this.records.set(fen, { fen, move, depth, nodes, full, correction });
    if (this.records.size > capacity) {
      // Evict the oldest of the shallowest searches.
      let victim;
      for (const item of this.records.values())
        if (
          !victim ||
          Number(item.correction) < Number(victim.correction) ||
          (item.correction === victim.correction && item.depth < victim.depth)
        )
          victim = item;
      this.records.delete(victim.fen);
      if (victim.fen === fen) return false;
    }
    return true;
  }
  list() {
    return [...this.records.values()];
  }
}

// Verify a backup independently before merging any entries into local storage.
export async function importLessons(doc, Chess) {
  if (
    doc?.format !== "gambit-lessons-v1" ||
    !Array.isArray(doc.examples) ||
    doc.examples.length > capacity
  )
    throw Error("Invalid backup");
  const result = new Lessons([]);
  for (const [i, entry] of doc.examples.entries()) {
    const { fen, move, nodes, depth, full } = entry;
    if (
      typeof fen !== "string" ||
      fen.length > 110 ||
      !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(move) ||
      typeof full !== "boolean" ||
      !Number.isSafeInteger(nodes) ||
      nodes < 1 ||
      !Number.isInteger(depth) ||
      depth < 4 ||
      depth > 255
    )
      throw Error("Invalid lesson");
    const pos = new Chess(fen + " 1");
    if (
      position(pos) !== fen ||
      !result.learn(pos, {
        move,
        depth,
        nodes,
        full,
        correction: entry.correction === true,
      })
    )
      throw Error("Invalid position");
    if (i % 32 === 31) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return result;
}
