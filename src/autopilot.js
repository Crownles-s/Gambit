// Keep every fifth distinct position out of all gradient updates.
export function heldOut(position) {
  let bucket = 0;
  for (const ch of position) bucket = (bucket * 31 + ch.charCodeAt(0)) >>> 0;
  return bucket % 5 === 0;
}

export function partition(trace, stable = false) {
  const unique = [...new Map(trace.map((row) => [row.position, row])).values()];
  const training = [],
    check = [];
  unique.forEach((row, i) => {
    const validate = stable ? heldOut(row.position) : i % 5 === 4;
    (validate ? check : training).push(row);
  });
  return { training, check };
}

export const phases = ["Opening", "Middle", "Ending"];
export function phaseStats(history) {
  const rows = phases.map((phase) => ({ phase, n: 0, misses: 0 }));
  for (const game of history) {
    for (const row of rows) {
      const sample = game?.phases?.[row.phase];
      if (
        !sample ||
        !Number.isInteger(sample.n) ||
        sample.n < 1 ||
        sample.n > 4 ||
        !Number.isInteger(sample.misses) ||
        sample.misses < 0 ||
        sample.misses > sample.n
      )
        continue;
      row.n += sample.n;
      row.misses += sample.misses;
    }
  }
  // A single disagreement should not set the curriculum.
  const focus = rows
    .filter((r) => r.misses >= 2)
    .sort(
      (a, b) => (b.misses + 1) / (b.n + 2) - (a.misses + 1) / (a.n + 2),
    )[0]?.phase;
  return { rows, focus };
}

export function teacherPlan(trace, focus, reviewLoss = false, stable = false, expanded = false, targeted = false, weakness = false) {
  const { training, check } = partition(trace, stable);
  // Prefer uncertain decisions, skipping tablebase positions and forced moves.
  function select(rows, preferred, review, limit = 4) {
    const ordered = rows
      .filter((r) => !r.exact && r.moves.length > 1)
      .sort((a, b) => Math.max(...a.target) - Math.max(...b.target));
    const priority = preferred
      ? ordered.filter((row) => row.phase === preferred).slice(0, 2)
      : [];
    // Review the last two non-forced decisions by the losing side, even
    // when the search was confident. Keep validation selection unbiased.
    const mistakes = review
      ? rows.filter(r => r.reward === -1 && !r.exact && r.moves.length > 1).slice(-2)
      : [];
    if(targeted && review){
      // Only alter training selection. Keep the independent check unbiased.
      const error=row=>Number.isFinite(row.reward) && Number.isFinite(row.predicted)
        ? Math.abs(row.predicted-row.reward) : 0;
      const surprises=ordered.slice().sort((a,b)=>error(b)-error(a));
      const defense=surprises.find(r=>r.defense || (r.quiet && r.reward===-1));
      const swings=weakness ? ordered.filter(r=>Number.isFinite(r.drop85)&&r.drop85>.25)
        .sort((a,b)=>b.drop85-a.drop85).slice(0,2) : [];
      return [...new Set([...swings,surprises[0],defense,...priority,...mistakes,...ordered])]
        .filter(Boolean).slice(0,limit);
    }
    return [...new Set([...mistakes, ...priority, ...ordered])].slice(0, limit);
  }
  return [...select(training, focus, reviewLoss), ...select(check, null, false, expanded ? 8 : 4)];
}

// Stockfish reports from the side to move, just like Jonathan's value head.
export function teacherValue(score) {
  if (!Number.isFinite(score?.value)) return null;
  if (score.type === "cp") return Math.tanh(score.value / 400);
  if (score.type === "mate" && score.value !== 0) return Math.sign(score.value);
  return null;
}

export function applyTeacher(row, move, score) {
  if (!row.moves.includes(move)) throw Error("Invalid teacher move");
  if (score !== undefined) {
    row.teacherValue = teacherValue(score);
    if (row.teacherValue === null) throw Error("Invalid teacher evaluation");
  }
  row.teacher = row.moves.map((m) => Number(m === move));
}

export function validCoachGame(game) {
  if (
    !game ||
    !["title", "outcome", "note"].every((k) => typeof game[k] === "string")
  )
    return false;
  return [game.tree, game.forge].every((metric) => {
    if (metric == null) return true;
    if (typeof metric.accepted !== "boolean") return false;
    if (
      metric.value &&
      ![metric.value.before, metric.value.after].every(Number.isFinite)
    )
      return false;
    return [metric.start, metric.end].every(
      (r) => r && [r.n, r.hits, r.prob, r.loss].every(Number.isFinite),
    );
  });
}

export function historyRows(rows) {
  return Array.isArray(rows)
    ? rows
        .filter(
          (r) =>
            r &&
            typeof r.reason === "string" &&
            [r.n, r.trained, r.taught, r.checked].every(
              (n) => Number.isInteger(n) && n >= 0 && n <= 160,
            ) &&
            typeof r.saved === "boolean",
        )
        .slice(0, 50)
    : [];
}
export function summary(rows) {
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  return rows.length
    ? rows.length +
        (rows.length === 1 ? " game · " : " games · ") +
        rows.filter((r) => r.saved).length +
        " promoted · " +
        sum("trained") +
        " training positions · " +
        sum("n") +
        " held out · Stockfish " +
        sum("taught") +
        " taught / " +
        sum("checked") +
        " checked"
    : "No completed games yet.";
}

// A restart can resume only between games, never from partial gradient updates.
export function resumableRun(run, choice, net, hasRollback) {
  return (
    !!run &&
    [0, 5, 20].includes(run.total) &&
    Number.isSafeInteger(run.completed) &&
    run.completed > 0 &&
    (!run.total || run.completed < run.total) &&
    run.choice === choice &&
    run.games === net.games &&
    run.coached === (net.coached ?? 0) &&
    typeof run.autopilot === "boolean" &&
    typeof run.promoted === "boolean" &&
    (!run.promoted || (choice === "local" && hasRollback))
  );
}
