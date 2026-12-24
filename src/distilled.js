import w from "../models/spatial34.json" with { type: "json" };
import book from "../models/openings34.json" with { type: "json" };
const pieces = "pnbrqk";
const square = (s, turn) =>
  (s.charCodeAt(0) - 97 + (s[1] - 1) * 8) ^ (turn === "w" ? 0 : 56);
export function planes(board) {
  const x = new Float32Array(768);
  for (const p of board.board().flat())
    if (p)
      x[
        (pieces.indexOf(p.type) + (p.color === board.turn() ? 0 : 6)) * 64 +
          square(p.square, board.turn())
      ] = 1;
  return x;
}
export function finish(h) {
  const logits = new Float32Array(128);
  let v = w["value.bias"][0];
  for (let j = 0; j < 128; j++) logits[j] = w["out.bias"][j >> 6];
  for (let i = 0; i < 512; i++) {
    v += h[i] * w["value.weight"][i];
    for (let c = 0; c < 2; c++)
      logits[c * 64 + (i & 63)] += h[i] * w["out.weight"][c * 8 + (i >> 6)];
  }
  return { logits, value: Math.tanh(v) };
}
const offsets = Array.from({ length: 64 }, (_, i) => {
  const a = [];
  for (let k = 0; k < 9; k++) {
    const x = (i & 7) + (k % 3) - 1,
      y = (i >> 3) + Math.floor(k / 3) - 1;
    if (x >= 0 && x < 8 && y >= 0 && y < 8) a.push(k, 8 * y + x);
  }
  return a;
});
export function spatial(board) {
  let h = planes(board);
  for (let layer = 0; layer < 3; layer++) {
    const weights = w["layers." + layer + ".weight"],
      bias = w["layers." + layer + ".bias"],
      next = new Float32Array(512),
      channels = h.length >> 6;
    for (let i = 0; i < 512; i++) {
      const c = i >> 6,
        o = offsets[i & 63];
      let sum = bias[c];
      for (let j = 0; j < channels; j++) {
        const start = (c * channels + j) * 9;
        for (let k = 0; k < o.length; k += 2)
          sum += weights[start + o[k]] * h[64 * j + o[k + 1]];
      }
      next[i] = Math.max(0, sum) + (layer ? h[i] : 0);
    }
    h = next;
  }
  return finish(h);
}
export function guide(board, moves, pred, search50 = false) {
  const row = book[board.fen().split(" ").slice(0, 4).join(" ")];
  const turn = board.turn();
  return moves.map(
    (m) =>
      0.26 *
        (pred.logits[square(m.from, turn)] +
          pred.logits[64 + square(m.to, turn)]) +
      (search50 ? 0.48 : 0.34) * Math.log1p(row?.[m.lan] || 0),
  );
}
const cost = { p: 1, n: 3.15, b: 3.25, r: 5, q: 9, k: 0 };
export const gain = (m) =>
  (cost[m.captured] || 0) + (m.promotion ? cost[m.promotion] - 1 : 0);
// Legal raw chess.js moves avoid constructing SAN in the inner capture loop.
// No transposition scores survive the search or bypass repetition checks.
export function quiet(
  b,
  depth = 3,
  alpha = -100,
  beta = 100,
  budget = { left: 36 },
) {
  if (!depth || --budget.left < 0 || (budget.end != null && performance.now() >= budget.end)) return 0;
  const check = b.inCheck(),
    moves = b._moves();
  if (!moves.length) return check ? -90 : 0;
  let best = check ? -100 : 0;
  if (best >= beta) return best;
  alpha = Math.max(alpha, best);
  const list = moves
    .filter((m) => check || m.captured || m.promotion)
    .sort((a, b) => gain(b) - gain(a) || cost[a.piece] - cost[b.piece]);
  for (const m of list) {
    const g = gain(m);
    b._makeMove(m);
    let s;
    try {
      s = g - quiet(b, depth - 1, g - beta, g - alpha, budget);
    } finally {
      b._undoMove();
    }
    best = Math.max(best, s);
    alpha = Math.max(alpha, best);
    if (alpha >= beta || budget.left <= 0) break;
  }
  return best;
}

// Reconsider forcing moves even when the initial policy gave them no visits.
// Rank only the candidates that hold material, allowing a small positional sacrifice.
export function tacticalVotes(board, edges, end, enhanced = false, search50 = false) {
  if (enhanced && edges.some((e) => e.move.san.endsWith("#")))
    return edges.map((e) => (e.move.san.endsWith("#") ? 1 : 0));
  const candidates = edges.filter((c) => c.n || gain(c.move) > 0);
  const rest = edges
    .filter((c) => !c.n && !gain(c.move))
    .sort((a, b) => b.prior - a.prior);
  candidates.push(...rest.slice(0, 4));
  if (enhanced)
    candidates.push(...rest.slice(4).filter((e) => e.move.san.endsWith("+")));
  let top = -Infinity;
  for (const c of candidates) {
    if (performance.now() >= end) return null;
    if (c.mate) c.balance = -90;
    else if (c.move.san.endsWith("#")) c.balance = 90;
    else if (c.swing !== undefined) c.balance = c.swing;
    else {
      board.move(c.move);
      try {
        c.balance = gain(c.move) - (search50 ? exchange(board, end) : quiet(board));
        if (board.isDraw()) c.balance = 0;
      } finally {
        board.undo();
      }
    }
    top = Math.max(top, c.balance);
  }
  const votes = edges.map((c) => {
    if (c.balance === undefined) return 0;
    const gap = top - c.balance;
    return (
      (c.n + 0.1 + c.prior) *
      (enhanced && c.n ? Math.exp((0.8 * c.sum) / c.n) : 1) *
      Math.exp(-Math.min(60, Math.max(0, gap - 0.35) * 3.4))
    );
  });
  return votes;
}

export function exchange(board, end) {
  return quiet(board, 5, -100, 100, { left: 72, end });
}

// Relative ranks keep the same move incentives for either side.
export function phasePriors(board, moves) {
  const side = board.turn();
  const rank = square => side === "w" ? +square[1] : 9 - square[1];
  const men = board.board().flat().filter(Boolean);
  const force = men.reduce((s, p) => s + (p.type === "p" ? 0 : cost[p.type]), 0);
  if (force > 14) {
    if (board.moveNumber() > 10) return null;
    return moves.map(m => {
      if (m.san.startsWith("O")) return 0.55;
      if (m.captured || m.san.endsWith("+")) return 0;
      if ("nb".includes(m.piece) && rank(m.from) === 1) return 0.32;
      if (m.piece === "p" && "de".includes(m.to[0]) && rank(m.to) === 4) return 0.28;
      return m.piece === "q" ? -0.35 : 0;
    });
  }
  const pawns = men.filter(p => p.color !== side && p.type === "p");
  const center = s => Math.abs(s.charCodeAt(0) - 100.5) + Math.abs(rank(s) - 4.5);
  return moves.map(m => {
    if (m.piece === "k") return 0.22 * (center(m.from) - center(m.to));
    if (m.piece !== "p") return 0;
    const blocked = pawns.some(p => rank(p.square) > rank(m.to) &&
      Math.abs(p.square.charCodeAt(0) - m.to.charCodeAt(0)) <= 1);
    return blocked ? 0 : 0.22 * (rank(m.to) - 2);
  });
}
