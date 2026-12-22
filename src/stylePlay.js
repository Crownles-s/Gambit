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
export function adapt(policy, style) {
  if (!style?.moves) return policy;
  const aggressive = (style.checks + style.captures) / style.moves > 0.23;
  return (board, moves) => {
    const original = policy ? policy(board, moves) : moves.map(() => 0);
    return moves.map((m, i) => {
      const reply = style.lines.find(
        (r) => r.key === m.after.split(" ").slice(0, 4).join(" "),
      );
      // Prefer solid development against attackers. Seek forcing play against quieter players.
      let bias = aggressive
        ? m.san.startsWith("O")
          ? 1.5
          : "nb".includes(m.piece)
            ? 0.38
            : 0
        : /[+#]/.test(m.san)
          ? 0.9
          : m.captured
            ? 0.48
            : 0;
      if (reply) bias += Math.min(1.4, 0.45 * reply.n);
      return original[i] + bias;
    });
  };
}
