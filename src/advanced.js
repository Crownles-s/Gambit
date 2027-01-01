import { estimateTotal } from "./benchmark.js";

export const ranges = {
  Count: [1, 1000],
  Sims: [1, 32768],
  Time: [20, 60000],
  Workers: [1, 8],
  Elo: [1320, 3190],
  SFTime: [20, 60000],
  Depth: [0, 99],
  Nodes: [0, 1000000000],
};
export function validSetup(c) {
  return (
    !!c &&
    Object.entries(ranges).every(
      ([key, [lo, hi]]) =>
        Number.isInteger(c[key]) && c[key] >= lo && c[key] <= hi,
    ) &&
    ["hybrid80", "search7910", "search85", "local"].includes(c.Version) &&
    ["random", "ordered", "standard"].includes(c.Opening) &&
    ["white", "black", "w", "b"].includes(c.Color) &&
    [0, 90, 450, 1000].includes(c.Speed)
  );
}
export const paired = (c) => c.Color.length === 1;
export function sideAt(c, n) {
  const first = c.Color[0];
  return paired(c) && n % 2 ? (first === "w" ? "b" : "w") : first;
}
export function openingOrder(c, size, random = Math.random) {
  const order = [];
  if (!size) throw Error("Missing openings");
  while (order.length < c.Count) {
    const ids = Array.from({ length: size }, (_, i) => i);
    if (c.Opening === "random") {
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
    }
    for (const id of ids) {
      order.push(id);
      if (paired(c)) order.push(id);
      if (order.length >= c.Count) break;
    }
  }
  return order.slice(0, c.Count);
}
export function ratingSeries(c, games) {
  const curve = [];
  let points = 0;
  let skipped = 0;
  const step = paired(c) ? 2 : 1;
  for (let i = 0; i + step <= games.length; i += step) {
    const values = games.slice(i, i + step).map((g) => g.point);
    if (values.some((v) => v == null)) {
      skipped++;
      continue;
    }
    points += values.reduce((a, b) => a + b, 0) / step;
    curve.push(estimateTotal(curve.length + 1, points, c.Elo));
  }
  return { latest: curve.at(-1), curve, skipped, pending: games.length % step };
}
export function breakdown(games, field) {
  const rows = new Map();
  for (const game of games) {
    const key = game[field];
    const row = rows.get(key) ?? { key, n: 0, points: 0, capped: 0 };
    if (game.point == null) row.capped++;
    else {
      row.n++;
      row.points += game.point;
    }
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.n - a.n);
}
export function initialStats() {
  return { moves: 0, nodes: 0, depth: 0, ms: 0, visits: 0 };
}
export function accumulate(row, result, elapsed) {
  row.moves++;
  row.nodes += result.tacticalNodes ?? result.nodes ?? 0;
  row.depth += result.searchDepth ?? result.depth ?? 0;
  row.ms += elapsed;
  row.visits += result.visits ?? 0;
}
export function validateRun(saved, size) {
  if (!saved || !validSetup(saved.config) || typeof saved.model !== "string")
    return false;
  const { config: c, games, archive, order, stats } = saved;
  return (
    Array.isArray(order) &&
    order.length === c.Count &&
    order.every(
      (v, i) =>
        Number.isInteger(v) &&
        v >= 0 &&
        v < size &&
        (!paired(c) || !(i % 2) || order[i - 1] === v),
    ) &&
    Array.isArray(games) &&
    games.length < c.Count &&
    games.every(
      (g, i) =>
        g &&
        [0, 0.5, 1, null].includes(g.point) &&
        g.side === sideAt(c, i) &&
        typeof g.opening === "string" &&
        typeof g.phase === "string" &&
        Number.isFinite(g.duration),
    ) &&
    Array.isArray(archive) &&
    archive.length === games.length &&
    archive.every((p) => typeof p === "string") &&
    Array.isArray(stats) &&
    stats.length === 2 &&
    stats.every((r) =>
      Object.keys(initialStats()).every(
        (k) => Number.isFinite(r?.[k]) && r[k] >= 0,
      ),
    )
  );
}

export function validPresets(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= 16 &&
    rows.every(
      (r) =>
        typeof r?.name === "string" &&
        r.name.trim().length > 0 &&
        r.name.length <= 36 &&
        validSetup(r.config),
    )
  );
}
