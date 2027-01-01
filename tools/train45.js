import { flags34 } from "./controls.js";
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { FastBoard } from "./treeFast.js";
import {
  sample,
  predictTree,
  treeSearch,
  update,
  validNet,
} from "../src/tree.js";
const [extra = "docs/v45/extra.jsonl", output = "runs/refit45", rounds = "4"] =
  process.argv.slice(2);
mkdirSync(output, { recursive: true });
const read = (p) => JSON.parse(readFileSync(p));
const save = (name, obj) => {
  const path = output + "/" + name;
  writeFileSync(path + ".tmp", JSON.stringify(obj) + "\n");
  renameSync(path + ".tmp", path);
};
const key = (r) => r.fen.split(" ").slice(0, 4).join(" ");
const sources = JSON.parse(
  zstdDecompressSync(readFileSync("docs/distill/samples.zst")),
);
const rows = Array.from({ length: 8 }, (_, i) =>
  sources["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse),
)
  .flat()
  .sort((a, b) => a.id - b.id);
if (rows.length !== 40000) throw Error("Incomplete archive");
const held = rows.slice(-4000),
  exclude = new Set(held.map(key));
const base = { ...read("tests/fixtures/treeWeights.json"), ...flags34, search44: true };
let net = structuredClone(base),
  seed = 45117;
const rng = () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
function example(r) {
  const board = new FastBoard(r.fen),
    moves = board.moves({ verbose: true }),
    best = moves.findIndex((m) => m.lan === r.move);
  if (best < 0 || !Number.isFinite(r.cp))
    throw Error("Bad teacher label: " + r.fen);
  return {
    ...sample(board, moves),
    target: moves.map((_, i) => +(i === best)),
    reward: Math.tanh(r.cp / 400),
    best,
  };
}
const train = rows.slice(0, -4000).filter((r) => !exclude.has(key(r)));
const seen = new Set(train.map(key));
let replayed = 0;
function fit(r, rate) {
  const ex = example(r);
  const { logits } = predictTree(net, ex);
  const hard = logits[ex.best] + 1.5 < Math.max(...logits) && r.depth >= 7;
  update(net, ex, rate);
  if (hard) {
    update(net, ex, rate * 0.35);
    replayed++;
  }
}
for (let i = 0; i < train.length; i++) {
  const j = i + Math.floor(rng() * (train.length - i));
  [train[i], train[j]] = [train[j], train[i]];
  fit(train[i], 0.00045 * (1 - (0.8 * i) / train.length));
  if (i % 5000 === 0) console.log("Teacher", i);
}
console.log("Base fit finished");
const additional = readFileSync(extra, "utf8")
  .trim()
  .split("\n")
  .map(JSON.parse)
  .filter((r) => {
    if (exclude.has(key(r)) || seen.has(key(r))) return false;
    seen.add(key(r));
    return true;
  });
for (const row of additional) fit(row, 0.00025);
net.extra45 = additional.length;
const trace = [];
for (let game = 0; game < Number(rounds); game++) {
  const board = new FastBoard(),
    batch = [],
    moves = [];
  while (!board.isGameOver() && moves.length < 120) {
    const r = treeSearch(board, net, {
      simulations: 5,
      explore: moves.length < 24,
      rng,
    });
    batch.push({ ...r.example, side: board.turn() });
    moves.push(r.move);
    board.move(r.move);
  }
  const lost = board.isCheckmate() ? board.turn() : null;
  for (const row of batch.reverse()) {
    row.reward = lost
      ? lost === row.side
        ? -1
        : 1
      : board.isDraw()
        ? 0
        : null;
    update(net, row, 0.0003);
  }
  net.games++;
  trace.push({ moves, lost, draw: board.isDraw() });
  console.log("Self-play", game + 1, moves.length);
}
if (!validNet(net)) throw Error("Invalid checkpoint");
const metrics = [base, net].map(() => ({ correct: 0, loss: 0, mse: 0 }));
for (const r of held) {
  const ex = example(r);
  [base, net].forEach((model, i) => {
    const { logits, value } = predictTree(model, ex),
      peak = Math.max(...logits);
    metrics[i].correct += +(logits.indexOf(peak) === ex.best);
    metrics[i].loss +=
      (Math.log(logits.reduce((s, x) => s + Math.exp(x - peak), 0)) +
        peak -
        logits[ex.best]) /
      held.length;
    metrics[i].mse += (value - ex.reward) ** 2 / held.length;
  });
}
save("fit.json", {
  training: train.length,
  additional: additional.length,
  replayed,
  validation: held.length,
  metrics,
  trace,
});
save("student.json", net);
console.log(metrics);
