import { Chess } from "chess.js";
export function studyStats(games) {
  const openings = new Map(),
    squares = new Map();
  for (const game of games) {
    if (!game.versusBot) continue;
    const name = game.opening || "Other positions";
    const r = openings.get(name) ?? {
      name,
      count: 0,
      wins: 0,
      draws: 0,
      reviewed: 0,
      mistakes: 0,
    };
    r.count++;
    r.wins += Number(game.outcome === "Win");
    r.draws += Number(game.outcome === "Draw");
    if (game.review) {
      r.reviewed++;
      for (const error of game.review.missed ?? []) {
        r.mistakes++;
        if (!/^[a-h][1-8]$/.test(error.to)) continue;
        const items = squares.get(error.to) ?? [];
        items.push(error);
        squares.set(error.to, items);
      }
    }
    openings.set(name, r);
  }
  return {
    openings: [...openings.values()].sort((a, b) => b.count - a.count),
    squares,
  };
}
export function validShelf(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 40 &&
    rows.every((r) => {
      try {
        if (
          typeof r?.fen !== "string" ||
          typeof r.note !== "string" ||
          r.note.length > 120
        )
          return false;
        new Chess(r.fen);
        return true;
      } catch {
        return false;
      }
    })
  );
}
export function comparison(a, b) {
  const same = [
    "Elo",
    "Time",
    "Sims",
    "Workers",
    "SFTime",
    "Depth",
    "Nodes",
    "Opening",
    "Color",
    "Count",
  ].every((k) => a.config[k] === b.config[k]);
  const delta =
    Number.isFinite(a.elo) && Number.isFinite(b.elo) ? a.elo - b.elo : null;
  return { same, delta };
}
export function monitor(data, ms) {
  const nodes = data.tacticalNodes ?? 0;
  return [
    Math.round(ms) + " ms",
    Math.round((1000 * nodes) / Math.max(ms, 1)).toLocaleString() +
      " tactical nodes/s",
    (data.hits ?? 0) + " cache hits",
    (data.reused ?? 0) + " visits reused",
    (data.workers || 1) + " worker(s)",
    data.gpu ? "GPU assisted" : data.simd ? "CPU · SIMD" : "CPU",
  ].join(" · ");
}
