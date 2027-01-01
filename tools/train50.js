// Deterministic fine-tuning from the local teacher archive. No match data.
import { readFileSync, writeFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { FastBoard } from "../src/fastBoard.js";
import { sample, predictTree, update, validNet } from "../src/tree.js";
import base from "../tests/fixtures/mcts-v4.5.json" with { type: "json" };

const archive = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
const rows = Array.from({ length: 8 }, (_, i) =>
  archive["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse)
).flat().sort((a, b) => a.id - b.id);
if (rows.length !== 40000) throw Error("Incomplete teacher archive");
const key = row => row.fen.split(" ").slice(0, 4).join(" ");
const excluded = new Set(rows.slice(-4000).map(key));
const net = { ...structuredClone(base), search50: true, replay50: 0 };
// Coprime stride mixes the eight shards without touching validation positions.
for (let i = 0; i < 36000 && net.replay50 < 4096; i++) {
  const row = rows[(i * 7919) % 36000];
  if (excluded.has(key(row)) || !Number.isFinite(row.cp)) continue;
  const board = new FastBoard(row.fen);
  const moves = board.moves({ verbose: true });
  if (moves.length < 2) continue;
  const best = moves.findIndex(m => m.lan === row.move);
  if (best < 0) throw Error("Illegal teacher move");
  excluded.add(key(row));
  const example = {
    ...sample(board, moves),
    target: moves.map((_, j) => Number(j === best)),
    reward: Math.tanh(row.cp / 400),
  };
  const { logits } = predictTree(net, example);
  const difficult = row.depth >= 7 && logits[best] + 1.5 < Math.max(...logits);
  const rate = 0.00018 * (1 - 0.9 * net.replay50 / 4096);
  update(net, example, difficult ? 1.3 * rate : rate);
  net.replay50++;
}
if (net.replay50 !== 4096 || !validNet(net)) throw Error("Invalid 5.0 model");
writeFileSync("models/mcts-v5.0.json", JSON.stringify(net) + "\n");
