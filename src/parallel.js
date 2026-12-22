export function budget(ms, inc, legal, check, ply) {
  const normal =
    check || legal > 35 ? 1800 : legal < 8 ? 540 : ply < 12 ? 850 : 1250;
  if (ms == null) return normal;
  return Math.max(
    20,
    Math.floor(
      Math.min(normal, ms * 0.18, ms / Math.max(14, 36 - ply / 3) + inc * 0.6),
    ),
  );
}
export function combine(rows) {
  const totals = new Map();
  for (const row of rows)
    for (const [move, n] of row.ranking ?? row.counts)
      totals.set(move, (totals.get(move) || 0) + n);
  return {
    ...rows[0],
    gpu: rows.some((r) => r.gpu),
    move: [...totals].sort((a, b) => b[1] - a[1])[0][0],
    visits: rows.reduce((n, r) => n + r.visits, 0),
    workers: rows.length,
  };
}
