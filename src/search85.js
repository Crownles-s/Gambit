// Bound the Monte Carlo share before iterative deepening. On short clocks
// a single wide evaluation can already consume the entire allowance.
export function reserve85(ms, edges, check, branch) {
  const forcing = edges.filter(
    (e) => e.move.captured || e.move.promotion || /[+#]/.test(e.move.san),
  ).length;
  const peak = Math.max(...edges.map((e) => e.prior));
  const fraction =
    check || forcing >= 3 || edges.some((e) => e.move.promotion)
      ? 0.96
      : ms < 100
        ? 0.95
        : peak > 0.62
          ? 0.94
          : forcing
            ? 0.9
            : 0.82;
  return ms * Math.min(0.98, fraction + (branch ? 0.04 : 0));
}

// Reconstruct the reversible prefix in the same format as make(). An
// incomplete FEN history gets a private key and cannot borrow draw bounds.
export function history85(board, code, age) {
  const n = board._halfMoves,
    h = board._history;
  if (!n) return "";
  if (n > h.length || n > 80) return "unknown:" + age;
  const start = h.length - n;
  const moves = [];
  // chess.js does not save the previous hash on a history entry.
  // Raw make/undo leave repetition counters unchanged.
  for (let i = 0; i < n; i++) moves.push(board._undoMove());
  let path = board.hash();
  while (moves.length) board._makeMove(moves.pop());
  for (let i = start; i < h.length; i++) path += "/" + code(h[i].move);
  return path;
}

// Reward king support, clear promotion paths and rooks behind passers.
export function conversion85(b) {
  const distance = (a, c) =>
    Math.max(Math.abs((a & 7) - (c & 7)), Math.abs((a >> 4) - (c >> 4)));
  let score = 0;
  for (let s = 0; s < 120; s++) {
    if (s & 8) {
      s += 7;
      continue;
    }
    const pawn = b._board[s];
    if (pawn?.type !== "p") continue;
    const us = pawn.color,
      them = us === "w" ? "b" : "w",
      step = us === "w" ? -16 : 16;
    const goal = (s & 7) + (us === "w" ? 0 : 112),
      left = distance(s, goal);
    if (left > 4) continue;
    let clear = true,
      passed = true;
    for (let j = s + step; !(j & 0x88); j += step) {
      if (b._board[j]) clear = false;
      for (const d of [-1, 0, 1]) {
        const p = b._board[j + d];
        if (p?.type === "p" && p.color === them) passed = false;
      }
    }
    if (!passed) continue;
    let bonus = 4 * (5 - left);
    if (
      clear &&
      distance(b._kings[them], goal) > left - Number(b.turn() === us)
    )
      bonus += 12 * (5 - left);
    for (let j = s - step; !(j & 0x88); j -= step) {
      const p = b._board[j];
      if (!p) continue;
      if (p.type === "r") bonus += p.color === us ? 16 : -12;
      break;
    }
    score += us === b.turn() ? bonus : -bonus;
  }
  return Math.max(-75, Math.min(75, score));
}
