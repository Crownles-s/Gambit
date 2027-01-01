// Reproduce both frozen branches locally. The last 4,000 teacher positions
// and any training duplicates of them are never used for gradient updates.
import { readFileSync, writeFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { FastBoard } from "../src/fastBoard.js";
import { encodeValue } from "../src/value56.js";
import { channels, convolution, moveSquares, patches, scale, validHybrid, width } from "../src/neural60.js";

const files = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
const rows = Array.from({ length: 8 }, (_, i) =>
  files["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse)
).flat().sort((a, b) => a.id - b.id);
if (rows.length !== 40000) throw Error("Incomplete teacher archive");
const key = r => r.fen.split(" ").slice(0, 4).join(" ");
const seen = new Set(rows.slice(-4000).map(key)), training = [];
for (const row of rows.slice(0, -4000)) {
  if (seen.has(key(row)) || !Number.isFinite(row.cp)) continue;
  const board = new FastBoard(row.fen), moves = board.moves({ verbose: true });
  const best = moves.findIndex(m => m.lan === row.move);
  if (best < 0) throw Error("Invalid teacher move");
  const { active, balance } = encodeValue(board);
  training.push({
    pieces: active.filter(i => i < 768),
    context: [balance, ...[768,769,770,771,772].map(i => +active.includes(i)), moves.length / 40],
    target: Math.tanh(row.cp / 400),
    indices: Uint16Array.from(patches(active)),
    moves: moves.map(m => moveSquares(m, board.turn())), best,
  });
  seen.add(key(row));
}

let seed = 6001;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const init = (n, radius) => Array.from({ length: n }, () => (2 * random() - 1) * radius);
const net = {
  version: 60, positions: training.length,
  embedding: init(768 * width, 0.045), bias: Array(width).fill(0.25),
  head: init(width, 0.045), context: [0.2, 0, 0, 0, 0, -0.05, 0.1],
  kernel: init(12 * 9 * channels, 0.12), convBias: Array(channels).fill(0.02),
  policy: init(2 * channels, 0.1),
};
const accum = new Float64Array(net.embedding.length).fill(0.01);
const h = new Float64Array(width);
function trainValue(row, rate) {
  h.set(net.bias);
  for (const p of row.pieces)
    for (let i = 0; i < width; i++) h[i] += net.embedding[p * width + i];
  let logit = 0;
  for (let i = 0; i < 7; i++) logit += row.context[i] * net.context[i];
  for (let i = 0; i < width; i++) {
    h[i] = Math.max(0, Math.min(1, h[i]));
    logit += h[i] * h[i] * net.head[i];
  }
  const pred = Math.tanh(logit), error = (row.target - pred) * (1 - pred * pred);
  for (let i = 0; i < 7; i++)
    net.context[i] += rate * error * row.context[i] * (i ? 1 : 0.03);
  for (let i = 0; i < width; i++) {
    const grad = h[i] === 1 ? 0 : 2 * error * h[i] * net.head[i];
    net.head[i] += rate * error * h[i] * h[i];
    net.bias[i] += rate * grad;
    h[i] = grad;
  }
  for (const p of row.pieces)
    for (let i = 0; i < width; i++) {
      const j = p * width + i;
      accum[j] += h[i] * h[i];
      net.embedding[j] += rate * h[i] / Math.sqrt(accum[j]);
    }
}

const maps = new Float32Array(64 * channels), delta = new Float32Array(128);
const headGrad = new Float64Array(2 * channels);
function trainPolicy({ moves, best, indices }, rate) {
  const scores = convolution(net, indices, maps);
  const logits = moves.map(([a, b]) => scores[a] + scores[b]);
  const max = Math.max(...logits);
  const weights = logits.map(x => Math.exp(x - max));
  const total = weights.reduce((a, b) => a + b, 0);
  delta.fill(0);
  headGrad.fill(0);
  for (let j = 0; j < moves.length; j++) {
    const diff = rate * (Number(j === best) - weights[j] / total);
    delta[moves[j][0]] += diff;
    delta[moves[j][1]] += diff;
  }
  for (let s = 0; s < 64; s++) {
    const a = delta[s], b = delta[s + 64];
    for (let i = 0; i < channels; i++) {
      const j = s * channels + i;
      if (!maps[j]) continue;
      headGrad[i] += a * maps[j];
      headGrad[i + channels] += b * maps[j];
      maps[j] = a * net.policy[i] + b * net.policy[i + channels];
      net.convBias[i] += maps[j];
    }
  }
  for (let i = 0; i < headGrad.length; i++) net.policy[i] += headGrad[i];
  for (let j = 0; j < indices.length; j += 2)
    for (let i = 0; i < channels; i++) net.kernel[indices[j+1] + i] += maps[indices[j] + i];
}

for (const rate of [0.008, 0.005, 0.0025, 0.001]) {
  for (let j = 0; j < training.length; j++) {
    const k = j + Math.floor(random() * (training.length - j));
    [training[j], training[k]] = [training[k], training[j]];
    trainValue(training[j], rate);
    trainPolicy(training[j], rate);
  }
}
net.embedding = net.embedding.map(v => Math.round(v * scale));
if (!validHybrid(net) || net.positions < 35000) throw Error("Invalid hybrid model");
writeFileSync("tests/fixtures/hybrid60.json", JSON.stringify(net, (_, v) =>
  typeof v === "number" ? +v.toFixed(7) : v) + "\n");
console.log("Distinct positions:", net.positions);
