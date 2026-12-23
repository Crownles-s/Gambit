import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { dailyPlan, season, continuationsFor } from "../src/season.js";
import { lesson } from "../src/coach.js";
test("daily set favors overdue and recurring themes, excludes early reviews and resumes", () => {
  const now = new Date(2026, 9, 2, 12).getTime();
  const tasks = ["due", "later", "new", "fork", "spare"].map((fen) => ({
    fen,
    tag: fen,
  }));
  Object.assign(tasks[0], { attempts: 1, due: now });
  Object.assign(tasks[1], { attempts: 1, due: now + 500 });
  const owner = {
    archive: [{ versusBot: true, review: { missed: [{ theme: "fork" }] } }],
    puzzles: tasks,
  };
  const { plan } = dailyPlan(owner, [], now);
  assert.deepEqual(plan.keys, ["due", "fork", "new", "spare"]);
  owner.daily = { ...plan, index: 2, clean: 1 };
  assert.equal(dailyPlan(owner, [], now + 2000).plan.index, 2);
  assert.equal(dailyPlan(owner, [], now + 86400000).plan.index, 0);
});
test("rolling points use ten duels and separate colors and local games", () => {
  const games = Array.from({ length: 11 }, (_, i) => ({
    versusBot: true,
    side: i ? "w" : "b",
    outcome: i ? "Win" : "Draw",
    opening: "Italian Game: Classical",
  }));
  games.push({ versusBot: false, outcome: "Loss" });
  const a = season(games);
  assert.equal(a.points.length, 11);
  assert.equal(a.points.at(-1), 95);
  assert.equal(a.rows[0].w.score, 100);
  assert.equal(a.rows[0].b.score, 50);
  assert.equal(season(games, 10, "b").points.length, 1);
});
test("analysis branches replay from the same root, stop at illegal continuations", () => {
  const b = new Chess(),
    played = b.move("d4");
  const row = {
    played,
    actual: { variation: ["d2d4", "d7d5", "a1a8"] },
    best: { move: "e2e4", variation: ["e2e4", "e7e5", "g1f3"] },
  };
  const lines = continuationsFor(row);
  assert.equal(lines.left[0].fen, lines.right[0].fen);
  assert.equal(lines.left.length, 3);
  assert.equal(lines.right[3].move.san, "Nf3");
  assert.equal(b.fen(), played.after);
});
test("fork coaching names the actual two targets", () => {
  const b = new Chess("3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1");
  const info = lesson({ played: b.move("Nf7+"), best: { move: "e5f7" } });
  assert.match(info.text, /king on h8/);
  assert.match(info.text, /queen on d8/);
});
