import assert from "node:assert/strict";
import test from "node:test";
import { Chess } from "chess.js";
import { digest, practiceStats, trends } from "../src/progress.js";
import { readFileSync, readdirSync } from "node:fs";
test("release has twenty-three engine choices, no retired MCTS snapshots", () => {
  const html = readFileSync("index.html", "utf8")
    .split('id="treeChoice"')[1]
    .split("</select>")[0];
  assert.deepEqual(
    [...html.matchAll(/option value="([^"]+)"/g)].map((m) => m[1]),
    ["trained", "student45", "search50", "search53", "search56", "search57", "search592", "hybrid60", "hybrid65", "dual70", "reuse71", "cnn72", "tactics73", "learn74", "search75", "fusion76", "large77", "phase78", "parallel79", "search795", "search799", "search7910", "hybrid80", "local"],
  );
  assert.equal(
    readdirSync("models").filter((f) => /^mcts-v/.test(f)).length,
    2,
  );
});
test("form includes draws, comparable windows and opening families only for duels", () => {
  const duel = (outcome, side = "w") => ({
    versusBot: true,
    opening: "French Defense: Advance",
    outcome,
    side,
  });
  const p = {
    archive: [
      { outcome: "Win" },
      duel("Win"),
      duel("Draw", "b"),
      duel("Win"),
      duel("Loss"),
      duel("Loss"),
      duel("Loss"),
    ],
    puzzles: [],
  };
  const stats = trends(p, 3);
  assert.equal(stats.score, 83);
  assert.equal(stats.change, 83);
  assert.equal(stats.best, 1);
  assert.equal(stats.families[0].name, "French Defense");
  assert.equal(trends(p, 3, "b").count, 1);
  assert.equal(trends(p, 3, "b").change, null);
  assert.equal(trends(p, 3, "b").families.length, 0);
});
test("only player decisions count and matching saved puzzles can be retried", () => {
  const b = new Chess();
  b.move("f3");
  b.move("e5");
  const row = {
    played: b.move("g4"),
    best: { move: "e2e4" },
    actual: { variation: ["g2g4", "d8h4"] },
    color: "w",
    loss: 65,
  };
  const review = digest(
    [row, { ...row, color: "b" }, { ...row, book: true }],
    "w",
  );
  const p = {
    archive: [{ versusBot: true, outcome: "Loss", side: "w", review }],
    puzzles: [{ fen: row.played.before }],
  };
  const scores = trends(p);
  assert.deepEqual(scores.quality, [{ name: "Opening", count: 1, score: 35 }]);
  assert.equal(scores.lessons[0].name, "Mate defence");
  assert.equal(scores.lessons[0].tasks.length, 1);
  assert.equal(practiceStats(p).due.length, 1);
});
