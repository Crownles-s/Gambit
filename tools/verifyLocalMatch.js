import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Chess } from "chess.js";
import assert from "node:assert/strict";
import { zstdDecompressSync } from "node:zlib";
import { predictTree, sample } from "../src/tree.js";
import { FastBoard } from "../src/fastBoard.js";
import { decision } from "./promote491.js";
import { evaluate } from "../src/apprentice.js";

const base = readFileSync("tests/fixtures/treeWeights.json"),
  student = readFileSync("tests/fixtures/mcts-v4.5.json");
const models = [JSON.parse(base), JSON.parse(student)];
const files = JSON.parse(
  zstdDecompressSync(readFileSync("docs/distill/samples.zst")),
);
const rows = Array.from({ length: 8 }, (_, i) =>
  files["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse),
)
  .flat()
  .sort((a, b) => a.id - b.id);
assert.equal(rows.length, 40000);
const validation = models.map(() => ({ loss: 0, mse: 0 }));
for (const { fen, move, cp } of rows.slice(-4000)) {
  const b = new FastBoard(fen),
    moves = b.moves({ verbose: true }),
    features = sample(b, moves);
  const index = moves.findIndex((m) => m.lan === move);
  models.forEach((net, i) => {
    const { value, logits } = predictTree(net, features);
    validation[i].loss += evaluate(logits, index).loss / 4000;
    validation[i].mse += (value - Math.tanh(cp / 400)) ** 2 / 4000;
  });
}
console.log("Held-out positions", 4000, validation);

const fixtures = JSON.parse(readFileSync("docs/v491/fixtures.json"));
assert.equal(fixtures.length, 250);
const openings = fixtures.map(([, , line]) => {
  const b = new Chess();
  b.loadPgn(line);
  return b.history();
});

function verify(root, levels) {
  const results = [];
  for (const [name, bytes] of [
    ["champion", base],
    ["student", student],
  ]) {
    const scores = [];
    for (let i = 0; i < 500; i++) {
      const row = JSON.parse(
        readFileSync(
          root + "/" + name + "/" + String(i + 1).padStart(3, "0") + ".json",
        ),
      );
      const b = new Chess();
      b.loadPgn(row.pgn);
      const h = b.getHeaders(),
        moves = b.history(),
        opening = openings[i >> 1];
      assert.equal(h[i % 2 ? "Black" : "White"], "Jonathan MCTS");
      assert.equal(
        h[i % 2 ? "White" : "Black"],
        "Stockfish 19 Lite " + levels[(i >> 1) % levels.length],
      );
      assert.equal(row.color, i % 2 ? "b" : "w");
      assert.equal(row.round, i + 1);
      assert.equal(moves.length, row.plies);
      assert.deepEqual(moves.slice(0, opening.length), opening);
      assert.ok(b.isGameOver());
      const score = b.isCheckmate() ? Number(b.turn() !== row.color) : 0.5;
      assert.equal(row.score, score);
      assert.equal(
        h.Result,
        b.isCheckmate() ? (b.turn() === "w" ? "0-1" : "1-0") : "1/2-1/2",
      );
      scores.push(score);
      assert.equal(row.result, h.Result);
    }
    const count = (v) => scores.filter((x) => x === v).length;
    const pairs = openings.map((_, i) => scores[i * 2] + scores[i * 2 + 1]);
    const bands = levels.map((_, i) =>
      pairs.reduce((sum, p, j) => sum + (j % levels.length === i ? p : 0), 0),
    );
    results.push({
      pairs,
      bands,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      wins: count(1),
      draws: count(0.5),
      losses: count(0),
      points: count(1) + count(0.5) / 2,
    });
  }
  const [before, after] = results;
  const elo = (p) => 400 * Math.log10(p / (500 - p));
  const delta = elo(after.points) - elo(before.points);
  let seed = 4545;
  const draws = Array.from({ length: 20000 }, () => {
    let a = 0,
      b = 0;
    for (let j = 0; j < 250; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const i = Math.floor((seed / 2 ** 32) * 250);
      a += before.pairs[i];
      b += after.pairs[i];
    }
    return elo(b) - elo(a);
  }).sort((a, b) => a - b);
  const interval = [draws[500], draws[19499]];
  const wins = after.bands.filter((x, i) => x > before.bands[i]).length;
  const passed =
    interval[0] > 0 &&
    validation[1].loss <= validation[0].loss &&
    validation[1].mse <= validation[0].mse;
  const ok = decision(
    {
      games: 500,
      openings: 250,
      before,
      after,
      validation,
      training: { elo: delta, interval },
      passed,
    },
    base,
    student,
  );
  console.log({
    levels,
    points: results.map((r) => r.points),
    bands: results.map((r) => r.bands),
    interval,
    wins,
    ok,
  });
  return ok && (levels.length === 1 || wins >= 3);
}
const first = verify(process.argv[2] ?? "runs/local60", [1400]);
if (process.argv[3]) {
  const confirmation = verify(process.argv[3], [1320, 1500, 1600, 1800, 2000]);
  assert.ok(first && confirmation, "Promotion criteria not met");
  console.log("Both gates passed");
}
