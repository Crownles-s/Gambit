import { readFileSync, writeFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { FastBoard } from "../src/fastBoard.js";
import { encodeValue } from "../src/value56.js";
import { scale } from "../src/neural60.js";
import { width, channels as C, blocks, patch65, tower, newTape, jointPolicy,
  endpoints, encodeMoves, outcomes, valid65 } from "../src/neural65.js";
import base from "../tests/fixtures/hybrid60.json" with {type:"json"};

const files = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
const parse = s => s.trim().split("\n").map(JSON.parse);
const rows = Array.from({ length: 8 }, (_, i) => parse(files["teacher-" + i + ".jsonl"]))
  .flat().sort((a, b) => a.id - b.id);
if (rows.length !== 40000) throw Error("Incomplete teacher archive");
const key = fen => fen.split(" ").slice(0, 4).join(" ");
const flip = file => "hgfedcba"["abcdefgh".indexOf(file)];
function mirror(fen) {
  const fields = fen.split(" ");
  if (fields[2] !== "-") return null;
  fields[0] = fields[0].split("/").map(rank => [...rank].reverse().join("")).join("/");
  if (fields[3] !== "-") fields[3] = flip(fields[3][0]) + fields[3][1];
  return fields.join(" ");
}
const seen = new Set();
for (const {fen} of rows.slice(-4000)) {
  seen.add(key(fen));
  if (mirror(fen)) seen.add(key(mirror(fen)));
}
const training = [], stats = { teacher: 0, extra: 0, opening: 0, mirror: 0 };
function add(row, source) {
  const {fen, cp, reward} = row;
  if (seen.has(key(fen))) return;
  const board = new FastBoard(fen), moves = board.moves({verbose:true});
  const labels = moves.map(m => row.choices?.get(m.lan) ?? Number(m.lan === row.move));
  const total = labels.reduce((a,b) => a + b, 0);
  if (!total) throw Error("No legal label for " + fen);
  const {active, balance} = encodeValue(board);
  const encoded = encodeMoves(moves, board.turn());
  training.push({
    pieces: active.filter(i => i < 768), indices: patch65(active),
    context: [balance, ...[768,769,770,771,772].map(i => Number(active.includes(i))), moves.length / 40],
    target: Number.isFinite(cp) ? Math.tanh(cp / 400) : null, reward,
    moves: encoded, squares: endpoints(encoded), labels: labels.map(v => v / total),
  });
  stats[source]++;
  seen.add(key(fen));
}
const teacher = rows.slice(0, -4000);
const extra = parse(readFileSync("docs/v45/extra.jsonl", "utf8"));
for (const row of teacher) add(row, "teacher");
for (const row of extra) add(row, "extra");
const choices = new Map();
for (const [fen, move, count] of parse(files["human.jsonl"])) {
  if (!choices.has(fen)) choices.set(fen, new Map());
  const table = choices.get(fen);
  table.set(move, (table.get(move) ?? 0) + count);
}
for (const [fen, table] of choices) add({fen, choices:table}, "opening");
for (const row of [...teacher, ...extra]) {
  const fen = mirror(row.fen);
  if (fen) add({...row, fen, move:row.move.replace(/[a-h]/g, (f, i) => i < 4 ? flip(f) : f)}, "mirror");
}
console.log(stats);

let seed = 6501;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const init = (n, r) => Array.from({length:n}, () => (2 * random() - 1) * r);
function widen(v, size, radius) {
  const out = init(v.length * 2, radius);
  v.forEach((x,i) => { out[i + Math.floor(i / size) * size] = x; });
  return out;
}
const net = {
  version:65, stats, embedding:widen(base.embedding.map(n => n / scale), width / 2, 0.04),
  bias:[...base.bias, ...Array(width / 2).fill(0.25)], head:widen(base.head, width / 2, 0.02),
  context:base.context.slice(), kernel:widen(base.kernel, C / 2, 0.09),
  convBias:widen(base.convBias, C / 2, 0), layers:init(2 * C * blocks, 0.02),
  policy:[...widen(base.policy, C / 2, 0.04), ...init(C, 0.02)],
  promotion:[0,0,0,0,1], outcomes:[0,1,0,-1,0,-1,0,-1,0],
};
const accum = new Float64Array(net.embedding.length).fill(0.04), hidden = new Float64Array(width);
function fitValue(row, rate) {
  if (row.target === null) return;
  hidden.set(net.bias);
  for (const p of row.pieces)
    for (let i = 0; i < width; i++) hidden[i] += net.embedding[p * width + i];
  let z = 0;
  for (let i = 0; i < 7; i++) z += net.context[i] * row.context[i];
  for (let i = 0; i < width; i++) {
    const a = hidden[i] = Math.max(0, Math.min(1, hidden[i]));
    z += a * a * net.head[i];
  }
  const pred = Math.tanh(z), error = (row.target - pred) * (1 - pred * pred);
  if (Number.isFinite(row.reward)) {
    const probs = outcomes(net, pred);
    for (let i = 0; i < 3; i++) {
      const g = rate * (Number(1 - row.reward === i) - probs[i]);
      net.outcomes[3*i] += g;
      net.outcomes[3*i+1] += g * pred;
      net.outcomes[3*i+2] += g * Math.abs(pred);
    }
  }
  for (let i = 0; i < 7; i++) net.context[i] += error * rate * row.context[i] * (i ? 1 : 0.025);
  for (let i = 0; i < width; i++) {
    const a = hidden[i], g = a < 1 ? 2 * a * error * net.head[i] : 0;
    net.head[i] += rate * error * a * a;
    net.bias[i] += rate * g;
    hidden[i] = g;
  }
  for (const p of row.pieces) for (let i = 0; i < width; i++) {
    const j = p * width + i, g = hidden[i];
    accum[j] += g * g;
    net.embedding[j] += rate * g / Math.sqrt(accum[j]);
  }
}

const tape = newTape(), delta = new Float32Array(C * 64), gradient = new Float32Array(C * 3);
const layerGrad = new Float32Array(net.layers.length);
function fitPolicy({indices, squares, moves, labels}, rate) {
  const h = tower(net, indices, squares, tape);
  const logits = jointPolicy(net, h, moves), max = Math.max(...logits);
  const exp = logits.map(x => Math.exp(x - max)), total = exp.reduce((s,v) => s+v,0);
  gradient.fill(0);
  delta.fill(0);
  layerGrad.fill(0);
  for (let m = 0; m < moves.length; m++) {
    const [from,to,promotion] = moves[m], d = rate * (labels[m] - exp[m] / total);
    net.promotion[promotion] += d;
    for (let i = 0; i < C; i++) {
      const f = from * C + i, t = to * C + i, a = h[f], b = h[t];
      gradient[i] += d * a;
      gradient[C+i] += d * b;
      gradient[2*C+i] += d * a * b;
      delta[f] += d * (net.policy[i] + b * net.policy[2*C+i]);
      delta[t] += d * (net.policy[C+i] + a * net.policy[2*C+i]);
    }
  }
  for (let i = 0; i < gradient.length; i++) net.policy[i] += gradient[i];
  for (let l = blocks-1; l >= 0; l--) {
    const x = tape[l], y = tape[l+1], start = 2*C*l, mask = 32 >> l;
    for (const s of squares) for (let i = 0; i < C; i++) {
      const j = s*C+i, d = y[j] > 0 ? delta[j] : 0;
      layerGrad[start+i] += d * x[j];
      layerGrad[start+C+i] += d * x[j ^ mask];
      y[j] = d;
    }
    for (const s of squares) for (let i = 0; i < C; i++) {
      const j = s*C+i;
      delta[j] = y[j] * (1+net.layers[start+i]) + y[j ^ mask] * net.layers[start+C+(i ^ mask)];
    }
  }
  for (let i = 0; i < net.layers.length; i++) net.layers[i] += 0.2 * layerGrad[i];
  for (const s of squares) for (let i = 0; i < C; i++) {
    const j = s*C+i;
    if (!tape[0][j]) delta[j] = 0;
    net.convBias[i] += delta[j];
  }
  for (let k = 0; k < indices.length; k += 2)
    for (let i = 0; i < C; i++) net.kernel[indices[k+1]+i] += delta[indices[k]+i];
}
for (const rate of [0.003, 0.001]) {
  for (let i = 0; i < training.length; i++) {
    const j = i + Math.floor(random() * (training.length - i));
    [training[i],training[j]] = [training[j],training[i]];
    fitValue(training[i], rate);
    fitPolicy(training[i], rate);
  }
}
net.embedding = net.embedding.map(v => Math.round(v * scale));
if (!valid65(net)) throw Error("Invalid weights");
writeFileSync("models/hybrid65.json", JSON.stringify(net, (_, v) =>
  typeof v === "number" ? +v.toFixed(7) : v) + "\n");
