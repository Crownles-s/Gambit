import { summarize } from "./analysis.js";
import { phase, diagnosis, turningPoints, priority } from "./mentor.js";
export function digest(rows, side) {
  const phases = {};
  const own = rows.filter(
    (r) => r.color === side && !r.book && r.verdict !== "Forced",
  );
  for (const r of own) {
    const x = (phases[phase(r)] ??= { count: 0, loss: 0 });
    x.count++;
    x.loss += Math.max(0, r.loss);
  }
  const missed = turningPoints(own, side).map(({ row }) => ({
    fen: row.played.before,
    to: row.played.to,
    ...diagnosis(row),
  }));
  const you=summarize(rows,side), opponent=summarize(rows,side==="w"?"b":"w");
  return { phases, missed, accuracy:you.total?100-you.loss:null, band:you.band, opponentBand:opponent.band };
}
function outcome(games) {
  const wins = games.filter((g) => g.outcome === "Win").length;
  const draws = games.filter((g) => g.outcome === "Draw").length;
  return {
    count: games.length,
    wins,
    draws,
    losses: games.length - wins - draws,
    score: games.length
      ? Math.round((100 * (wins + draws / 2)) / games.length)
      : null,
  };
}
export function trends(p, limit = 10, color = "", now = Date.now()) {
  const all = p.archive.filter(
    (g) => g.versusBot && (!color || color === g.side),
  );
  const games = all.slice(0, limit),
    recent = outcome(games),
    past = outcome(all.slice(limit, limit * 2));
  const openings = new Map(),
    themes = new Map(),
    phases = new Map();
  let run = 0,
    best = 0,
    reviewed = 0;
  for (const g of games) {
    run = g.outcome === "Win" ? run + 1 : 0;
    best = Math.max(best, run);
    if (typeof g.opening === "string" && g.opening) {
      const name = g.opening.split(":")[0].trim();
      if (!openings.has(name)) openings.set(name, []);
      openings.get(name).push(g);
    }
    if (!g.review) continue;
    reviewed++;
    for (const [name, stat] of Object.entries(g.review.phases)) {
      const group = phases.get(name) || { count: 0, loss: 0 };
      group.count += stat.count;
      group.loss += stat.loss;
      phases.set(name, group);
    }
    for (const { theme, fen } of g.review.missed) {
      if (!themes.has(theme)) themes.set(theme, []);
      themes.get(theme).push(fen);
    }
  }
  const lessons = [...themes]
    .map(([name, keys]) => ({
      name,
      count: keys.length,
      tasks: priority(
        p.puzzles.filter((q) => keys.includes(q.fen)),
        now,
      ),
    }))
    .sort((a, b) => b.count - a.count);
  const families = [...openings]
    .map(([name, group]) => ({ name, ...outcome(group) }))
    .filter((g) => g.count >= 3)
    .sort((a, b) => a.score - b.score || b.count - a.count);
  const quality = [...phases]
    .filter(([, x]) => x.count > 0)
    .map(([name, x]) => ({
      name,
      count: x.count,
      score: Math.max(0, Math.round(100 - x.loss / x.count)),
    }))
    .sort((a, b) => a.score - b.score);
  const sides = ["w", "b"].map((side) => ({
    side,
    ...outcome(games.filter((g) => g.side === side)),
  }));
  return {
    ...recent,
    sides,
    best,
    reviewed,
    lessons,
    quality,
    families,
    change: past.count === limit ? recent.score - past.score : null,
  };
}
export function practiceStats(p, now = Date.now()) {
  const tasks = p.puzzles;
  const due = priority(
    tasks.filter((t) => !t.attempts || t.due <= now),
    now,
  );
  const attempts = tasks.reduce((a, t) => a + (t.attempts || 0), 0),
    clean = tasks.reduce((a, t) => a + (t.clean || 0), 0);
  return {
    due,
    attempts,
    clean,
    mastered: tasks.filter((t) => t.level >= 3).length,
  };
}
