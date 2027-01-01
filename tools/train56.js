// Train the frozen positional branch independently of the player's online model.
import { readFileSync, writeFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { FastBoard } from "../src/fastBoard.js";
import { encodeValue, inputs, validValue, valueLogit, width } from "../src/value56.js";

const archive = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
const rows = Array.from({ length: 8 }, (_, i) =>
  archive["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse)
).flat().sort((a, b) => a.id - b.id);
if (rows.length !== 40000) throw Error("Incomplete teacher archive");
const key = row => row.fen.split(" ").slice(0, 4).join(" ");
const seen = new Set(rows.slice(-4000).map(key));
const training = [];
for (const row of rows.slice(0, -4000)) {
  if (seen.has(key(row)) || !Number.isFinite(row.cp)) continue;
  seen.add(key(row));
  training.push({ ...encodeValue(new FastBoard(row.fen)), target: Math.tanh(row.cp / 400) });
}
let seed = 5601;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const init = n => Array.from({ length: n }, () => (random() - 0.5) * 0.12);
const net = {
  positions: training.length, material: 0.22, offset: 0,
  embedding: init(inputs * width), bias: Array(width).fill(0), head: init(width),
};
const hidden = new Float64Array(width);
const accum = new Float64Array(net.embedding.length).fill(0.01);
for (const rate of [0.008, 0.004, 0.0015]) {
  for (let j = 0; j < training.length; j++) {
    const k = j + Math.floor(random() * (training.length - j));
    [training[j], training[k]] = [training[k], training[j]];
    const row = training[j];
    const estimate = Math.tanh(valueLogit(net, row, hidden));
    const error = (row.target - estimate) * (1 - estimate ** 2);
    net.material += rate * 0.04 * error * row.balance;
    net.offset += rate * error;
    for (let i = 0; i < width; i++) {
      const grad = error * net.head[i] * (1 - hidden[i] ** 2);
      net.head[i] += rate * error * hidden[i];
      net.bias[i] += rate * grad;
      for (const index of row.active) {
        const p = index * width + i;
        accum[p] += grad * grad;
        net.embedding[p] += rate * grad / Math.sqrt(accum[p]);
      }
    }
  }
}
if (!validValue(net) || net.positions < 10000) throw Error("Invalid value model");
writeFileSync("tests/fixtures/value56.json", JSON.stringify(net, (_, v) =>
  typeof v === "number" ? +v.toFixed(6) : v) + "\n");
console.log("Distinct teacher positions:", net.positions);
