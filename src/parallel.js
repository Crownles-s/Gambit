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
// The hard limit still respects remaining time and increment. Save time on
// forced moves and a single profitable recapture, keeping full time for multiple check evasions.
export function clockLimit(limit, moves, last, check) {
  if(moves.length===1) return Math.min(50,limit);
  if(check || !last?.captured) return limit;
  const captures=moves.filter(m=>m.captured || m.promotion || /[+#]/.test(m.san));
  const reply=captures[0], value={p:1,n:3,b:3,r:5,q:9,k:100};
  return captures.length===1 && reply.to===last.to && !reply.promotion &&
    value[reply.piece]<=value[reply.captured] ? Math.max(20,Math.floor(limit*0.7)) : limit;
}

export function workerCount(level, budget, cores, prefs) {
  if (level !== "tree" || budget <= 350 || prefs.power === "Battery") return 1;
  const cap = ["1", "2", "3"].includes(prefs.workers)
    ? Number(prefs.workers)
    : 3;
  return Math.min(cap, Math.max(1, Math.floor((cores || 2) / 2)));
}

export function combine(rows) {
  const totals = new Map();
  for (const row of rows) {
    const votes = row.ranking ?? row.counts;
    // A sharp tactical score and a raw visit count have different scales.
    // Allocate each worker influence in proportion to its completed visits.
    const sum = row.normalize ? votes.reduce((s, item) => s + item[1], 0) : 0;
    const scale = sum > 0 ? Math.max(1, row.visits) / sum : 1;
    for (const [move, n] of votes)
      totals.set(move, (totals.get(move) || 0) + n * scale);
  }
  const refuted = new Set(rows.flatMap((row) => row.refuted ?? []));
  const win = rows.find(row => row.mate);
  const order = [...totals].sort((a, b) => b[1] - a[1]);
  return {
    ...rows[0],
    refuted: [...refuted],
    mate: win?.mate,
    mateIn: win?.mateIn,
    gpu: rows.some((r) => r.gpu),
    simd: rows.some((r) => r.simd),
    hits:rows.reduce((s,r)=>s+(r.hits??0),0),
    tableHits:rows.reduce((s,r)=>s+(r.tableHits??0),0),
    tacticalNodes: rows.reduce((n,r) => n+(r.tacticalNodes ?? 0),0),
    move:
      win?.mate ??
      (order.find(([m]) => !refuted.has(m)) ?? order[0])[0],
    visits: rows.reduce((n, r) => n + r.visits, 0),
    reused: rows.reduce((n, r) => n + (r.reused ?? 0), 0),
    consultations: rows.reduce((n, r) => n + (r.consultations ?? 0), 0),
    depth: Math.max(...rows.map(r => r.depth ?? 0)) || undefined,
    workers: rows.length,
  };
}
