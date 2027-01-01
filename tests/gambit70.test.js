import { Chess } from "chess.js";
import test from "node:test";
import assert from "node:assert/strict";
import { FastBoard } from "../src/fastBoard.js";
import { networkChoice, treeSearch, validNet } from "../src/tree.js";
import { search85, hybrid80 } from "../tools/versions7910.js";
import { reserve85, history85, conversion85 } from "../src/search85.js";
import { packed85, sparse85 } from "../src/batch85.js";
import { encodeValue } from "../src/value56.js";
import model from "../models/hybrid80.json" with { type: "json" };
import { heldOut, teacherPlan } from "../src/autopilot.js";
import { recover } from "../src/recovery.js";
import { comparison, validShelf, studyStats } from "../src/study70.js";
import { openingPreferences } from "../src/repertoire7910.js";
test("8.5 is opt-in, inherits the wide network and keeps search history", () => {
  assert.equal(networkChoice(null, false), "hybrid80");
  assert.equal(networkChoice("search85", false), "search85");
  assert.ok(validNet(search85));
  assert.ok(!validNet({ ...search85, hybrid80: undefined }));
  const b = new FastBoard();
  for (const san of ["e4", "e5", "Nf3", "Nc6", "Ng1", "Nb8"]) b.move(san);
  const before = [b.fen(), b.hash(), b.history()];
  const path = history85(b, (m) => m.from * 128 + m.to, 1);
  assert.equal(
    path,
    history85(b, (m) => m.from * 128 + m.to, 2),
  );
  assert.equal(path.split("/").length, 5);
  const answer = treeSearch(b, search85, { ms: 60, simulations: 16 });
  assert.ok(b.moves({ verbose: true }).some((m) => m.lan === answer.move));
  assert.deepEqual([b.fen(), b.hash(), b.history()], before);
  assert.ok(!hybrid80.search85);
});
test("8.5 adjusts to checks, low clocks and advanced passers", () => {
  const edges = [
    { prior: 0.5, move: { san: "e4" } },
    { prior: 0.5, move: { san: "d4" } },
  ];
  assert.ok(reserve85(500, edges, false, 0) < reserve85(500, edges, true, 0));
  assert.ok(reserve85(40, edges, false, 1) < 40);
  assert.ok(conversion85(new FastBoard("7k/P7/8/8/8/8/8/5K2 w - - 0 1")) > 0);
});
test("GPU features and packed coefficients preserve training orientation and scale", () => {
  const words = packed85(model),
    f = new Float32Array(words.buffer),
    w = new Int16Array(words.buffer);
  assert.equal(words.length, 10050);
  for (const [layer, offset, key] of [
    [0, 2, "stem"],
    [1, 9346, "spatial"],
  ]) {
    const values = model[key + ".weight"];
    assert.ok(
      values.every(
        (v, i) => Math.abs(w[2 * offset + i] * f[layer] - v) < f[layer] * 0.51,
      ),
    );
    assert.equal(
      f[offset + values.length / 2],
      Math.fround(model[key + ".bias"][0]),
    );
  }
  const cells = sparse85(encodeValue(new FastBoard()).active);
  for (let i = 0; i < 64; i++) assert.ok(cells[i * 48] <= 45);
  const pawn = sparse85([0]);
  assert.ok(pawn.slice(1, pawn[0] + 1).includes(4));
  assert.ok(
    pawn.slice(9 * 48 + 1, 9 * 48 + 1 + pawn[9 * 48]).includes(14 * 9 + 4),
  );
});
test("targeted training prioritises evaluation swings and leaves holdout selection unchanged", () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({
    position: String(i),
    target: [0.5, 0.5],
    moves: ["a", "b"],
    reward: 0,
    predicted: 0,
  }));
  const target = rows.filter((r) => !heldOut(r.position)).at(-1);
  target.drop85 = 1;
  const run = (flag) => teacherPlan(rows, null, true, true, true, true, flag);
  assert.equal(run(true)[0], target);
  assert.deepEqual(
    run(true).filter((r) => heldOut(r.position)),
    run(false).filter((r) => heldOut(r.position)),
  );
});
test("recent reviewed duels affect only 8.5 opening preferences", () => {
  const rows = Array(3).fill({
    versusBot: true,
    side: "b",
    pgn: "1. e4 e5",
    outcome: "Win",
    review: {},
  });
  const args = [[], rows, [], new Chess().moves({ verbose: true }), "w"];
  assert.ok(
    openingPreferences(...args, true).e2e4 < openingPreferences(...args).e2e4,
  );
});
test("study positions, Black starts and benchmark comparability", () => {
  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 17";
  assert.ok(validShelf([{ fen, note: "e4" }]));
  assert.ok(!validShelf([{ fen: "bad", note: "?" }]));
  const row = { moves: ["e7e5"], level: "tree", side: "w", startFen: fen };
  const { game } = recover([row], { tree: true });
  assert.equal(game.moveNumber(), 18);
  assert.equal(game.getHeaders().FEN, fen);
  const stats = studyStats([
    {
      versusBot: true,
      opening: "Italian",
      outcome: "Win",
      review: { missed: [{ to: "e4", fen }] },
    },
  ]);
  assert.equal(stats.squares.get("e4").length, 1);
  assert.equal(stats.openings[0].wins, 1);
  assert.equal(
    comparison({ config: { Time: 50 } }, { config: { Time: 100 } }).same,
    false,
  );
});
