// Profile-specific statistics of the human's moves in finished bot duels.
export function observeStyle(old, game, side, start) {
  const style = old || {
    games: 0,
    moves: 0,
    checks: 0,
    captures: 0,
    lines: [],
  };
  const line = game.history({ verbose: true }).slice(start);
  if (!line.some((m) => m.color === side)) return style;
  style.games++;
  for (const [i, m] of line.entries()) {
    if (m.color !== side) continue;
    style.moves++;
    style.checks += Number(/[+#]/.test(m.san));
    style.captures += Number(!!m.captured);
    if (i >= 16) continue;
    const key = m.before.split(" ").slice(0, 4).join(" ");
    let row = style.lines.find((r) => r.key === key && r.move === m.lan);
    if (row) row.n++;
    else style.lines.push({ key, move: m.lan, n: 1 });
  }
  style.lines = style.lines.sort((a, b) => b.n - a.n).slice(0, 256);
  return style;
}
export function styleLabel(style) {
  if (!style?.moves) return "Learning your style · finish a duel first";
  return (
    style.games +
    " duels · " +
    Math.round((100 * style.captures) / style.moves) +
    "% captures · " +
    Math.round((100 * style.checks) / style.moves) +
    "% checks"
  );
}
// FastBoard omits SAN metadata, including the resulting FEN.
function replyKey(board, move) {
  if (move.after) return move.after.split(" ").slice(0, 4).join(" ");
  board.move(move);
  try {
    return board.fen().split(" ").slice(0, 4).join(" ");
  } finally {
    board.undo();
  }
}

export function adapt(policy, style, personality = "balanced", calibrated = false) {
  if (!style?.moves && personality === "balanced") return policy;
  const lines = new Map();
  for (const line of style?.lines ?? [])
    lines.set(line.key, Math.max(lines.get(line.key) ?? 0, line.n));
  const aggression = style?.moves ? (style.checks + style.captures) / style.moves : 0;
  // Ease into counterplay as observations accumulate. A single capture
  // shouldn't dictate the style of every subsequent game.
  const confidence = calibrated ? (style?.moves ?? 0) / ((style?.moves ?? 0) + 24) : 1;
  return (board, moves) => {
    const original = policy ? policy(board, moves) : moves.map(() => 0);
    return moves.map((m, i) => {
      const replies = lines.size ? lines.get(replyKey(board, m)) : 0;
      const solid = m.san.startsWith("O") ? 1.5 : "nb".includes(m.piece) ? 0.38 : 0;
      const forcing = /[+#]/.test(m.san) ? 0.9 : m.captured ? 0.48 : 0;
      let bias = style?.moves ? confidence * (aggression > 0.23 ? solid : forcing) : 0;
      if (replies) bias += Math.min(1.4, 0.45 * replies) * confidence;
      if (personality === "attacking") bias += forcing * 0.85;
      if (personality === "positional") {
        bias += solid * 0.8;
        if (m.piece === "p" && "cdef".includes(m.to[0])) bias += 0.25;
      }
      return original[i] + bias;
    });
  };
}
