// Compare both moves from the same side at the same Stockfish node budget.
// Exclude mate scores from ACPL rather than inventing a centipawn value.
export function teacherStats(checks) {
  let cp = 0,
    scored = 0,
    blunders = 0,
    missed = 0,
    tactics = 0;
  for (const { best, played, tactical } of checks) {
    if (!Number.isFinite(best?.value) || !Number.isFinite(played?.value))
      continue;
    const numeric = best.type === "cp" && played.type === "cp";
    const loss = numeric ? Math.max(0, best.value - played.value) : 0;
    if (numeric) {
      cp += loss;
      scored++;
    }
    const dropped =
      best.type === "mate" &&
      best.value > 0 &&
      !(played.type === "mate" && played.value > 0);
    const allows =
      played.type === "mate" &&
      played.value < 0 &&
      !(best.type === "mate" && best.value < 0);
    if (loss >= 200 || dropped || allows) blunders++;
    if (tactical) {
      tactics++;
      if (loss >= 100 || dropped || allows) missed++;
    }
  }
  return { cp, scored, blunders, missed, tactics, n: checks.length };
}

export function trainingStats(history) {
  const totals = { cp: 0, scored: 0, blunders: 0, missed: 0, tactics: 0, n: 0 };
  const strength = [];
  let seconds = 0,
    processed = 0,
    gain = 0,
    compared = 0;
  for (const row of history) {
    const { quality, reference, fitMs } = row;
    if (
      quality &&
      Object.keys(totals).every(
        (k) => Number.isSafeInteger(quality[k]) && quality[k] >= 0,
      )
    )
      for (const key of Object.keys(totals)) totals[key] += quality[key];
    if (Number.isFinite(fitMs) && fitMs > 0) {
      seconds += fitMs / 1000;
      processed += row.trained;
    }
    const checkpoint = row.saved ? reference?.after : reference?.before;
    if (
      checkpoint?.n &&
      Number.isFinite(checkpoint.hits) &&
      Number.isFinite(reference.before?.loss - checkpoint.loss)
    ) {
      strength.push((100 * checkpoint.hits) / checkpoint.n);
      gain += reference.before.loss - checkpoint.loss;
      compared++;
    }
  }
  return {
    ...totals,
    strength: strength.reverse(),
    speed: seconds ? processed / seconds : null,
    efficiency: compared ? (100 * gain) / compared : null,
  };
}

export function openingMoves(games, line) {
  const rows = new Map();
  for (const game of games) {
    if (!game.versusBot || !line.every((m, i) => game.moves[i] === m)) continue;
    const move = game.moves[line.length];
    if (!move) continue;
    const row = rows.get(move) ?? { move, n: 0, wins: 0, draws: 0 };
    row.n++;
    if (game.outcome === "Win") row.wins++;
    if (game.outcome === "Draw") row.draws++;
    rows.set(move, row);
  }
  return [...rows.values()].sort((a, b) => b.n - a.n);
}

export function lessonsFor(games) {
  const themes = new Map();
  for (const game of games)
    for (const { theme, fen, advice } of game.review?.missed ?? []) {
      if (!theme || !fen) continue;
      const item = themes.get(theme) ?? { theme, fen, advice, n: 0 };
      item.n++;
      themes.set(theme, item);
    }
  return [...themes.values()].sort((a, b) => b.n - a.n);
}
