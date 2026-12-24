// Include the halfmove clock because endgame move values can depend on it.
export const position = (game) => game.fen().split(" ").slice(0, 5).join(" ");
const frequency = (item) =>
  item?.correction
    ? Number.isSafeInteger(item.repeats) && item.repeats > 0
      ? Math.min(item.repeats, 1000000)
      : 1
    : 0;
const severity = (item) =>
  item?.mateError === true
    ? 1000
    : Number.isSafeInteger(item?.lossCp)
      ? Math.min(999, Math.max(0, item.lossCp))
      : 0;
const priority = (item) =>
  item?.correction ? frequency(item) + severity(item) / 100 : 0;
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
  correction(game, refuted = []) {
    const entry = this.records.get(position(game));
    if (!entry?.correction || refuted.includes(entry.move)) return null;
    const moves = game.moves({ verbose: true });
    const match = moves.find(m => m.lan === entry.move);
    if (!match) return null;
    if (match.san.endsWith("#")) return match.lan;
    if (moves.some(m => m.san.endsWith("#"))) return null;
    // A shallow search might never have visited this saved line.
    game.move(match);
    try {
      return game.moves().some(san => san.endsWith("#")) ? null : match.lan;
    } finally {
      game.undo();
    }
  }
  learn(game, result) {
    const { move, depth, nodes, full } = result;
    if (
      !Number.isInteger(depth) ||
      depth < 4 ||
      !Number.isFinite(nodes) ||
      nodes < 1 ||
      !game.moves({ verbose: true }).some((m) => m.lan === move)
    )
      return false;
    const old = this.records.get(position(game));
    if (result.correction === true && old?.correction && old.move === move) {
      old.repeats = frequency(old) + 1;
      if (result.mateError === true) old.mateError = true;
      else if (severity(result) > severity(old)) old.lossCp = severity(result);
      this.accept({ ...result, fen: old.fen });
      return true;
    }
    return this.accept({
      fen: position(game),
      move,
      depth,
      nodes,
      full,
      correction: result.correction === true,
      lossCp: result.lossCp,
      mateError: result.mateError,
      replaces: result.replaces,
    });
  }
  accept({
    fen,
    move,
    depth,
    nodes,
    full,
    correction = false,
    replaces,
    lossCp,
    mateError,
    repeats,
  }) {
    const old = this.records.get(fen);
    if (
      old?.correction &&
      !correction &&
      old.move !== move &&
      depth <= old.depth + 2
    )
      return false;
    correction = correction || !!(old?.correction && old.move === move);
    const same = old?.move === move;
    const impact = Math.max(
      same ? severity(old) : 0,
      severity({ lossCp, mateError }),
    );
    const count = Math.max(
      same ? frequency(old) : 0,
      frequency({ correction, repeats }),
    );
    const metadata = correction
      ? {
          ...(impact === 1000
            ? { mateError: true }
            : impact
              ? { lossCp: impact }
              : {}),
          ...(count > 1 ? { repeats: count } : {}),
        }
      : {};
    if (old && correction && !old.correction && old.move === move) {
      Object.assign(old, metadata);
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
    this.records.set(fen, {
      fen,
      move,
      depth,
      nodes,
      full,
      correction,
      ...metadata,
    });
    if (this.records.size > capacity) {
      // Protect recurring and costly errors before comparing depth.
      let victim;
      for (const item of this.records.values())
        if (
          !victim ||
          priority(item) < priority(victim) ||
          (priority(item) === priority(victim) && item.depth < victim.depth)
        )
          victim = item;
      this.records.delete(victim.fen);
      if (victim.fen === fen) return false;
    }
    return true;
  }
  curriculum(limit = 96) {
    // Stable ordering keeps newer lessons last among equally frequent mistakes.
    return this.list()
      .sort((a, b) => priority(a) - priority(b))
      .slice(-limit);
  }
  costly() {
    return this.list().filter(
      (item) => item.correction && severity(item) >= 300,
    ).length;
  }
  recurring() {
    return this.list().filter((item) => frequency(item) > 1).length;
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
    if (entry.correction === true) {
      const saved = result.records.get(fen);
      if (frequency(entry) > 1) saved.repeats = frequency(entry);
      if (entry.mateError === true) saved.mateError = true;
      else if (severity(entry)) saved.lossCp = severity(entry);
    }
    if (i % 32 === 31) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return result;
}
