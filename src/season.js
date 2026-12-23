import { Chess } from "chess.js";
import { priority } from "./mentor.js";
export const taskKey = (p) => p.fen.split(" ").slice(0, 4).join(" ");
export function dailyPlan(owner, presets, now = Date.now()) {
  const d = new Date(now);
  const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
  const pool = new Map(
    [...presets, ...owner.puzzles].map((p) => [taskKey(p), p]),
  );
  const saved = owner.daily;
  if (saved?.day === day && saved.keys.every((k) => pool.has(k)))
    return { plan: saved, tasks: saved.keys.map((k) => pool.get(k)) };
  const frequency = new Map();
  for (const game of owner.archive.filter((g) => g.versusBot).slice(0, 20))
    for (const r of game.review?.missed || [])
      frequency.set(r.theme, (frequency.get(r.theme) || 0) + 1);
  const available = priority(
    owner.puzzles.filter((q) => !q.attempts || q.due <= now),
    now,
  );
  const ordered = [
    ...available.filter((q) => q.attempts),
    ...available
      .filter((q) => !q.attempts)
      .sort(
        (a, b) =>
          (frequency.get(b.theme || b.tag) || 0) -
          (frequency.get(a.theme || a.tag) || 0),
      ),
  ];
  const offset = presets.length ? d.getDate() % presets.length : 0;
  const keys = [...new Set(ordered.map(taskKey))].slice(0, 5);
  for (const item of [...presets.slice(offset), ...presets.slice(0, offset)]) {
    if (keys.length >= 3) break;
    const k = taskKey(item);
    if (!keys.includes(k) && !owner.puzzles.some((p) => taskKey(p) === k))
      keys.push(k);
  }
  return {
    plan: { day, keys, index: 0, clean: 0, helped: false },
    tasks: keys.map((k) => pool.get(k)),
  };
}
export function season(archive, limit = 100, side = "") {
  const games = archive
    .filter((g) => g.versusBot && (!side || side === g.side))
    .slice(0, limit)
    .reverse();
  const score = (g) =>
    g.outcome === "Win" ? 1 : g.outcome === "Draw" ? 0.5 : 0;
  const openings = new Map();
  const points = games.map((g, i) => {
    const name = g.opening?.split(":")[0].trim();
    if (name) {
      if (!openings.has(name)) openings.set(name, { name, w: [], b: [] });
      openings.get(name)[g.side]?.push(g);
    }
    const span = games.slice(Math.max(0, i - 9), i + 1);
    return Math.round(
      (100 * span.reduce((a, x) => a + score(x), 0)) / span.length,
    );
  });
  const rows = [...openings.values()]
    .map(({ name, w, b }) => {
      const cell = (list) => ({
        n: list.length,
        score: list.length
          ? Math.round(
              (100 * list.reduce((x, g) => x + score(g), 0)) / list.length,
            )
          : null,
      });
      return { name, w: cell(w), b: cell(b), ...cell([...w, ...b]) };
    })
    .sort(
      (a, b) =>
        Number(b.n >= 3) - Number(a.n >= 3) || a.score - b.score || b.n - a.n,
    );
  return { games, points, rows };
}
export function continuationsFor(row) {
  const same = row.played.lan === row.best.move;
  const build = (moves, fallback) => {
    const b = new Chess(row.played.before),
      steps = [{ fen: b.fen(), move: null }];
    for (const m of moves?.length ? moves : [fallback]) {
      if (!m) break;
      try {
        const move = b.move(m);
        steps.push({ fen: b.fen(), move });
      } catch {
        break;
      }
    }
    return steps;
  };
  return {
    left: build(
      same ? row.alternative : row.actual?.variation,
      same ? null : row.played.lan,
    ),
    right: build(row.best.variation, row.best.move),
    same,
  };
}
