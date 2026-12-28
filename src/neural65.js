import { moveSquares, patches } from "./neural60.js";

export const width = 256, channels = 64, blocks = 4;
export function valid65(net) {
  const vector = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  return net?.version === 65 && vector(net.embedding, 768 * width) &&
    net.embedding.every(v => Number.isInteger(v) && Math.abs(v) <= 32767) &&
    vector(net.bias, width) && vector(net.head, width) && vector(net.context, 7) &&
    vector(net.kernel, 108 * channels) && vector(net.convBias, channels) &&
    vector(net.layers, blocks * channels * 2) && vector(net.policy, 3 * channels) &&
    vector(net.promotion, 5) && vector(net.outcomes, 9);
}

// Calibrate the scalar evaluation to win, draw and loss probabilities.
export function outcomes(net, value) {
  const scores = [0, 3, 6].map(i => net.outcomes[i] + value * net.outcomes[i + 1] +
    Math.abs(value) * net.outcomes[i + 2]);
  const best = Math.max(...scores);
  const p = scores.map(s => Math.exp(s - best)), sum = p[0] + p[1] + p[2];
  return p.map(v => v / sum);
}

export function encodeMoves(moves, side) {
  return moves.map(m => {
    const [from, to] = moveSquares(m, side);
    return [from, to - 64, m.promotion ? "nbrq".indexOf(m.promotion) + 1 : 0];
  });
}

export function patch65(active) {
  // The shared stencil addresses 32-channel rows in Jonathan 6.0.
  return Uint16Array.from(patches(active), i => 2 * i);
}

// Sparse 3x3 stem followed by four grouped 1x1 residual layers. Each layer
// mixes a different channel pairing. Only legal endpoints need the tower.
export function tower(net, indices, squares, tape) {
  let h = tape[0];
  for (const s of squares) h.set(net.convBias, s * channels);
  for (let k = 0; k < indices.length; k += 2) {
    const dst = indices[k], src = indices[k + 1];
    for (let i = 0; i < channels; i++) h[dst + i] += net.kernel[src + i];
  }
  for (const s of squares)
    for (let j = s * channels; j < (s + 1) * channels; j++) h[j] = Math.max(0, h[j]);
  for (let l = 0; l < blocks; l++) {
    const out = tape[l + 1], base = 2 * channels * l, mask = 32 >> l;
    for (const s of squares) {
      const start = s * channels;
      for (let i = 0; i < channels; i++) {
        const j = start + i;
        out[j] = Math.max(0, h[j] * (1 + net.layers[base + i]) +
          h[j ^ mask] * net.layers[base + channels + i]);
      }
    }
    h = out;
  }
  return h;
}

export const newTape = () => Array.from({length: blocks + 1}, () => new Float32Array(64 * channels));
export const endpoints = moves => [...new Set(moves.flatMap(([from, to]) => [from, to]))];

// The interaction term distinguishes moves sharing either endpoint.
export function jointPolicy(net, h, moves) {
  return moves.map(([from, to, promotion]) => {
    let score = net.promotion[promotion];
    for (let i = 0; i < channels; i++) {
      const a = h[from * channels + i], b = h[to * channels + i];
      score += a * net.policy[i] + b * net.policy[channels + i] + a * b * net.policy[2 * channels + i];
    }
    return score;
  });
}
