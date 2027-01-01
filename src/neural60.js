// Both networks use side-relative piece planes, a1 = 0 for White.
export const width = 128, channels = 32, scale = 4096;
const pieces = "pnbrqk";
const prices = [100, 320, 335, 510, 940, 0];
const square = s => s.charCodeAt(0) - 97 + 8 * (s[1] - 1);
export function moveSquares(move, side) {
  const flip = side === "w" ? 0 : 56;
  return [square(move.from) ^ flip, (square(move.to) ^ flip) + 64];
}

export function validHybrid(n) {
  const vector = (a, size) => Array.isArray(a) && a.length === size && a.every(Number.isFinite);
  return n?.version === 60 && vector(n.embedding, 768 * width) &&
    n.embedding.every(v => Number.isInteger(v) && Math.abs(v) <= 32767) &&
    vector(n.bias, width) && vector(n.head, width) && vector(n.context, 7) &&
    vector(n.kernel, 12 * 9 * channels) && vector(n.convBias, channels) &&
    vector(n.policy, 2 * channels);
}

// Integer additions make an incremental evaluation identical to a refresh.
// Each ply owns a reusable pair of perspective accumulators.
export class Accumulator {
  constructor(board, net, vectorUpdate = null) {
    this.net = net;
    this.vectorUpdate = vectorUpdate;
    const width = net.bias.length;
    this.ply = 0;
    const initial=new Int32Array(2*width+1), work=vectorUpdate?.work;
    if(work)work.fill(0);
    this.stack=[work??initial];
    for (let i = 0; i < 120; i++) {
      if (i & 8) { i += 7; continue; }
      const p = board._board[i];
      if (p) this.change(i, p.type, p.color, 1);
    }
    if(work){initial.set(work);this.stack[0]=initial;}
  }
  change(i, type, color, sign) {
    const width = this.net.bias.length;
    const row = this.stack[this.ply], kind = pieces.indexOf(type);
    const sq = (i >> 4) * 8 + (i & 7);
    const white = ((kind + (color === "w" ? 0 : 6)) * 64 + (sq ^ 56)) * width;
    const black = ((kind + (color === "b" ? 0 : 6)) * 64 + sq) * width;
    const w = this.net.embedding;
    if (this.vectorUpdate) this.vectorUpdate(row, white, black, sign);
    else for (let j = 0; j < width; j++) {
      row[j] += sign * w[white + j];
      row[width + j] += sign * w[black + j];
    }
    row[2 * width] += sign * (color === "w" ? 1 : -1) * prices[kind];
  }
  push(m) {
    const source = this.stack[this.ply++];
    const row=this.stack[this.ply] ??= new Int32Array(source.length);
    const work=this.vectorUpdate?.work;
    if(work)this.stack[this.ply]=work;
    this.stack[this.ply].set(source);
    this.change(m.from, m.piece, m.color, -1);
    if (m.captured) {
      const dest = m.flags & 8 ? m.to + (m.color === "w" ? 16 : -16) : m.to;
      this.change(dest, m.captured, m.color === "w" ? "b" : "w", -1);
    }
    this.change(m.to, m.promotion || m.piece, m.color, 1);
    if (m.flags & (32 | 64)) {
      const kingSide = m.flags & 32;
      this.change(m.from + (kingSide ? 3 : -4), "r", m.color, -1);
      this.change(m.from + (kingSide ? 1 : -1), "r", m.color, 1);
    }
    if(work){row.set(work);this.stack[this.ply]=row;}
  }
  pop() {
    this.ply--;
  }
  evaluate(board, mobility) {
    const row = this.stack[this.ply], net = this.net, side = board.turn();
    const width = net.bias.length;
    const offset = side === "w" ? 0 : width;
    const us = board.getCastlingRights(side), them = board.getCastlingRights(side === "w" ? "b" : "w");
    const c = net.context;
    let result = c[0] * row[width * 2] * (offset ? -0.01 : 0.01) +
      c[1] * us.k + c[2] * us.q + c[3] * them.k + c[4] * them.q +
      c[5] * board.inCheck() + c[6] * (mobility / 40);
    if(this.output)return this.output(row,offset,result);
    for (let i = 0; i < width; i++) {
      const h = Math.min(1, Math.max(0, net.bias[i] + row[offset + i] / scale));
      result += net.head[i] * h * h;
    }
    return result;
  }
}

// Sparse 3x3 convolution. Precompute the output squares touched by each
// piece, then apply the same 1x1 origin/destination heads on every square.
const stencil = Array.from({ length: 768 }, (_, piece) => {
  const indices = [];
  for (let k = 0; k < 9; k++) {
    const file = (piece & 7) + 1 - k % 3, rank = ((piece >> 3) & 7) + 1 - Math.floor(k / 3);
    if (file >= 0 && rank >= 0 && file < 8 && rank < 8)
      indices.push((rank * 8 + file) * channels, ((piece >> 6) * 9 + k) * channels);
  }
  return indices;
});

export function patches(active) {
  const result = [];
  for (const piece of active) if (piece < 768) result.push(...stencil[piece]);
  return result;
}

export function convolution(net, indices, h = new Float32Array(64 * channels)) {
  const scores = new Float32Array(128);
  for (let s = 0; s < 64; s++) h.set(net.convBias, s * channels);
  for (let k = 0; k < indices.length; k += 2) {
    const dst = indices[k], src = indices[k + 1];
    for (let i = 0; i < channels; i++) h[dst + i] += net.kernel[src + i];
  }
  for (let s = 0; s < 64; s++) {
    let from = 0, to = 0;
    for (let i = 0; i < channels; i++) {
      const j = s * channels + i;
      const a = h[j] = Math.max(0, h[j]);
      from += a * net.policy[i];
      to += a * net.policy[channels + i];
    }
    scores[s] = from;
    scores[s + 64] = to;
  }
  return scores;
}
