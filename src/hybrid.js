import { gain } from "./distilled.js";

const value = { p: 100, n: 320, b: 335, r: 510, q: 940, k: 0 };

// Use chess.js's 0x88 squares, as in FastBoard. Scores are in centipawns.
export function positionScore(board, search56 = false, strategic = false) {
  const squares = board._board;
  const files = new Int8Array(16);
  let score = 0, force = 0, whiteBishops = 0, blackBishops = 0;
  for (let i = 0; i < 120; i++) {
    if (i & 8) { i += 7; continue; }
    const p = squares[i];
    if (!p) continue;
    const sign = p.color === "w" ? 1 : -1;
    const file = i & 7, rank = i >> 4;
    const center = 7 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);
    score += sign * value[p.type];
    if (p.type === "p") {
      files[file + (sign === 1 ? 0 : 8)]++;
      const advance = sign === 1 ? 6 - rank : rank - 1;
      score += sign * (advance * advance * 2 + center * 2);
    } else {
      force += value[p.type];
      if (search56 && p.type === "b") {
        if (sign === 1) whiteBishops++;
        else blackBishops++;
      }
      if (p.type === "n" || p.type === "b") score += sign * center * 6;
    }
  }
  if (search56) {
    score += 32 * (Number(whiteBishops >= 2) - Number(blackBishops >= 2));
    for (let i = 0; i < 120; i++) {
      if (i & 8) { i += 7; continue; }
      const p = squares[i];
      if (!p || (p.type !== "p" && p.type !== "r")) continue;
      const sign = p.color === "w" ? 1 : -1;
      const f = i & 7, offset = sign === 1 ? 0 : 8;
      if (p.type === "r") {
        if (!files[offset + f]) score += sign * (files[8 - offset + f] ? 12 : 24);
        if (strategic && (i >> 4) === (sign === 1 ? 1 : 6))
          score += sign * 18;
        continue;
      }
      // Count only the front pawn on doubled files. A pawn behind the
      // runner on a neighboring file cannot prevent it from passing.
      let passed = true;
      for (let j = i - sign * 16; !(j & 0x88) && passed; j -= sign * 16) {
        for (let d = -1; d <= 1; d++) {
          const blocker = squares[j + d];
          if (blocker?.type === "p" && (d === 0 || blocker.color !== p.color)) passed = false;
        }
      }
      const advance = sign === 1 ? 6 - (i >> 4) : (i >> 4) - 1;
      if (passed) score += sign * (8 + advance ** 2 * (force <= 1500 ? 4 : 2));
      if (strategic) {
        const behind = i + sign * 16;
        const supported = [-1, 1].some(d =>
          squares[behind + d]?.type === "p" && squares[behind + d].color === p.color);
        if (supported) score += sign * (passed ? 14 + advance * 3 : 8);
        if (passed && force <= 1500) {
          const next = i - sign * 16;
          const distance = k => Math.max(Math.abs((k & 7) - f), Math.abs((k >> 4) - (next >> 4)));
          score += (distance(board._kings.b) - distance(board._kings.w)) * 6;
          if (squares[next]) score -= sign * advance * 6;
        }
      }
    }
  }
  const advantage = score;
  if (force <= 1500 && Math.abs(advantage) > 250) {
    const { w, b } = board._kings;
    const distance = Math.max(Math.abs((w & 7) - (b & 7)), Math.abs((w >> 4) - (b >> 4)));
    score += Math.sign(advantage) * (7 - distance) * 6;
  }
  for (const side of ["w", "b"]) {
    const sign = side === "w" ? 1 : -1;
    const offset = side === "w" ? 0 : 8;
    for (let f = 0; f < 8; f++) {
      const n = files[offset + f];
      if (!n) continue;
      score -= sign * 15 * (n - 1);
      if ((!f || !files[offset + f - 1]) && (f === 7 || !files[offset + f + 1]))
        score -= sign * 12;
    }
    const king = board._kings[side], file = king & 7, rank = king >> 4;
    const central = 7 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);
    if (force <= 1500) {
      score += sign * central * 9;
      // When ahead, restrict the defending king and bring the kings closer.
      if (advantage * sign < -250) score += sign * central * 10;
    } else {
      score -= sign * central * 6;
      for (let d = -1; d <= 1; d++) {
        const shield = squares[king - sign * 16 + d];
        if (shield?.type === "p" && shield.color === side) score += sign * 12;
      }
    }
  }
  return board.turn() === "w" ? score : -score;
}

// On short clocks protect time for the reply search, especially in crowded
// positions. Long searches can spend more time gathering MCTS visits.
export function replyReserve(ms, legal) {
  if (!Number.isFinite(ms) || legal < 2) return 0;
  return Math.min(ms * 0.4, 8 + legal * 0.65, ms * 0.18 + 12);
}

// Tactical re-ranking can introduce a move that MCTS never visited. Verify
// those finalists before the deeper search and keep any exact refutations.
export function screenReplies(board, edges, votes, end) {
  const order = edges.map((_, i) => i).filter(i => !edges[i].mate)
    .sort((a, b) => votes[b] - votes[a]);
  let safe = 0;
  for (const i of order) {
    if (safe === 4 || performance.now() >= end) return;
    const edge = edges[i];
    if (edge.n) {
      // Already expanded by MCTS. Known mates were filtered above.
      safe++;
      continue;
    }
    board.move(edge.move);
    try {
      if (!board.isDrawByFiftyMoves() && !board.isThreefoldRepetition() &&
          !board.isInsufficientMaterial()) {
        for (const reply of board._moves()) {
          if (performance.now() >= end) return;
          board._makeMove(reply);
          try {
            if (board.isCheckmate()) {
              edge.mate = true;
              break;
            }
          } finally {
            board._undoMove();
          }
        }
      }
      if (!edge.mate) safe++;
    } finally {
      board.undo();
    }
  }
}

// Search every opposing reply, then extend captures, promotions and check
// evasions. Only use candidates whose reply search finished.
export function hybridVotes(board, edges, votes, end, search56 = false,
  { progressive = false, strategic = false, nodes = 1400, accumulator } = {}) {
  const order = edges.map((_, i) => i).filter(i => !edges[i].mate)
    .sort((a, b) => votes[b] - votes[a]).slice(0, 4);
  if (order.length < 2 || performance.now() >= end) return null;
  let remaining = nodes;
  function evaluate(mobility) {
    const base = positionScore(board, search56, strategic);
    if (!accumulator) return base;
    const estimate = accumulator.evaluate(board, mobility) * 400;
    // Preserve material priorities when the learned estimate is uncertain.
    return base + Math.max(-85, Math.min(85, (estimate - base) * 0.35));
  }
  function search(depth, alpha, beta, recapture) {
    if (--remaining < 0 || performance.now() >= end) return null;
    const check = board.inCheck();
    const moves = board._moves();
    if (!moves.length) return check ? -30000 : 0;
    if (board.isDrawByFiftyMoves() || board.isThreefoldRepetition() ||
        board.isInsufficientMaterial()) return 0;
    // NNUE includes mobility. Resolve immediate recaptures before trusting
    // a material swing at the horizon, within the same clock and node cap.
    if (depth <= 0) {
      if (accumulator) {
        if (depth <= -2 || (!check && recapture === undefined))
          return evaluate(moves.length);
      } else if (!search56 || !check || depth < 0) {
        return evaluate(moves.length) + Math.min(40, moves.length);
      }
    }
    let best = depth >= 3 || check ? -Infinity : evaluate(moves.length);
    if (best >= beta) return best;
    alpha = Math.max(best, alpha);
    const options = depth >= 3 || check ? moves :
      moves.filter(m => m.promotion || (m.captured && (depth > 0 || m.to === recapture)));
    options.sort((a, b) => gain(b) - gain(a) || value[a.piece] - value[b.piece]);
    for (const move of options) {
      board._makeMove(move);
      board._incPositionCount();
      accumulator?.push(move);
      let child;
      try {
        child = search(depth - 1, -beta, -alpha, move.captured ? move.to : undefined);
      } finally {
        accumulator?.pop();
        board._decPositionCount(board._hash);
        board._undoMove();
      }
      if (child === null) return null;
      best = Math.max(best, -child);
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  let scores = [];
  // In narrow positions, spend the remaining node budget on quiet plans.
  // An unfinished deeper iteration never replaces a complete one.
  const limit = strategic && edges.length <= 14 ? 5 : 3;
  for (let depth = 3; depth <= limit; depth++) {
    const iteration = [];
    for (const i of order) {
      board.move(edges[i].move);
      accumulator?.push(board._history.at(-1).move);
      try {
        const cutoff = search56 && iteration.length ? 200 - Math.max(...iteration) : Infinity;
        const reply = search(depth, -Infinity, cutoff);
        if (reply === null) break;
        iteration.push(-reply);
      } finally {
        accumulator?.pop();
        board.undo();
      }
    }
    if (iteration.length < order.length) {
      if (scores.length) break;
      if (!progressive || iteration.length < 2) return null;
      scores = iteration;
      break;
    }
    scores = iteration;
  }
  const top = Math.max(...scores);
  // Keep the original votes of unexamined moves on timeout. Only downweight
  // a move after a completed alternative has demonstrated a better score.
  const partial = scores.length < order.length;
  const result = partial ? votes.slice() : votes.map(() => 0);
  scores.forEach((score, j) => {
    const i = order[j];
    const gap = top - score;
    // Keep MCTS preferences for close moves. Penalize material losses sharply.
    result[i] = (partial ? votes[i] : votes[i] + 0.15 + edges[i].prior) *
      Math.exp(-Math.min(60, gap / 90 + Math.max(0, gap - 65) / 25));
  });
  return result.some((v, i) => v > 0 && !edges[i].mate) ? result : null;
}
