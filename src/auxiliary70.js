// Independent scalar reader for the CC0 37f18f62d772 HalfKAv2_hm network.
// Only static positions go in. No engine, move generator or search is loaded.
import asset from "../models/auxiliary70.json" with { type: "json" };

export function decodeAuxiliary(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  function int() {
    const value = data.getInt32(offset, true);
    offset += 4;
    return value;
  }
  function check(ok) {
    if (!ok) throw Error("Invalid Jonathan 7.0 auxiliary weights");
  }
  function compressed(n, Type) {
    for (const c of "COMPRESSED_LEB128") check(bytes[offset++] === c.charCodeAt(0));
    const size = int(), end = offset + size;
    check(size >= n && end <= bytes.length);
    const out = new Type(n);
    for (let i = 0; i < n; i++) {
      let v = 0, bits = 0, b;
      do {
        check(offset < end && bits < 32);
        b = bytes[offset++];
        v |= (b & 127) << bits;
        bits += 7;
      } while (b & 128);
      if (bits < 32 && (b & 64)) v |= -1 << bits;
      out[i] = v;
      check(out[i] === v);
    }
    check(offset === end);
    return out;
  }
  function dense(inputs, outputs) {
    const bias = Int32Array.from({ length: outputs }, int);
    const weights = new Int8Array(bytes.buffer, bytes.byteOffset + offset, inputs * outputs);
    offset += weights.length;
    return { bias, weights };
  }
  check(int() === 0x7af32f20 && int() === 0x1c103c92);
  const description = int();
  check(description === 84);
  offset += description;
  check(int() === 0x7f234db8);
  const bias = compressed(128, Int16Array);
  const embeddings = compressed(22528 * 128, Int16Array);
  const psqt = compressed(22528 * 8, Int32Array);
  const heads = Array.from({ length: 8 }, () => {
    check(int() === 0x6333712a);
    return [dense(128, 16), dense(32, 32), dense(32, 1)];
  });
  check(offset === bytes.length);
  return { bias, embeddings, psqt, heads };
}

function affine(layer, inputs, row) {
  let sum = layer.bias[row], k = row * inputs.length;
  for (let j = 0; j < inputs.length; j++) sum += inputs[j] * layer.weights[k++];
  return sum;
}
const clip = x => Math.max(0, Math.min(127, x));
const features = new Uint8Array(128), hidden = new Uint8Array(32);
const sums = new Int32Array(128);
let network;
const cache = new Map();

function perspective(board, color, bucket, offset) {
  const { bias, embeddings, psqt } = network;
  sums.set(bias);
  // 0x88 board coordinates -> relative ranks, king on files e-h.
  const king = board._kings[color], file = king & 7;
  const rank = (king >> 4) ^ (color === "w" ? 0 : 7);
  const group = rank * 4 + Math.min(file, 7 - file);
  const mirror = (color === "w" ? 56 : 0) ^ (file < 4 ? 7 : 0);
  let score = 0;
  for (let square = 0; square < 120; square++) {
    if (square & 8) { square += 7; continue; }
    const p = board._board[square];
    if (!p) continue;
    const plane = p.type === "k" ? 10 : 2 * "pnbrq".indexOf(p.type) + Number(p.color !== color);
    const index = (group * 11 + plane) * 64 + ((((square >> 4) * 8) + (square & 7)) ^ mirror);
    score += psqt[index * 8 + bucket];
    const start = index * 128;
    for (let j = 0; j < 128; j++) sums[j] += embeddings[start + j];
  }
  for (let j = 0; j < 64; j++)
    features[offset + j] = (clip(sums[j]) * clip(sums[j + 64])) >> 7;
  return score;
}

export function prepareAuxiliary() {
  if (network) return;
  const raw = atob(asset.data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  network = decodeAuxiliary(bytes);
}

// Return side-to-move positional units, before Jonathan's fusion and draw rules.
export function auxiliary(board) {
  const key = board.hash();
  if (cache.has(key)) return cache.get(key);
  if (!network) prepareAuxiliary();
  let pieces = 0;
  for (const p of board._board) if (p) pieces++;
  const bucket = Math.max(0, Math.min(7, (pieces - 1) >> 2));
  const us = board.turn();
  const diff = perspective(board, us, bucket, 0) -
    perspective(board, us === "w" ? "b" : "w", bucket, 64);
  const [first, second, last] = network.heads[bucket];
  // 15 squared features, 15 linear features and two padding bytes.
  for (let i = 0; i < 15; i++) {
    const x = affine(first, features, i);
    hidden[i] = clip(Math.floor(x * x / 524288));
    hidden[i + 15] = clip(x >> 6);
  }
  const skip = Math.trunc(affine(first, features, 15) * 9600 / 8128);
  let value = last.bias[0] + skip;
  for (let i = 0; i < 32; i++)
    value += last.weights[i] * clip(affine(second, hidden, i) >> 6);
  const result = Math.trunc(diff / 32) + Math.trunc(value / 16);
  if (cache.size >= 16384) cache.clear();
  cache.set(key, result);
  return result;
}
