// Browser model files store only the learned residual for the shipped network.
const version = "gambit-forge-gsp2-v1";
export function encodeProfile(profile) {
  return JSON.stringify({
    format: version,
    games: profile.games,
    rows: profile.rows.map(([id, row]) => [id, Array.from(row)]),
  });
}
export function decodeProfile(text) {
  const { format, games, rows } = JSON.parse(text);
  if (
    format !== version ||
    !Number.isSafeInteger(games) ||
    games < 1 ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 20480
  )
    throw Error("Choose a Gambit Forge model.");
  const seen = new Set();
  return {
    games,
    rows: rows.map((entry) => {
      if (!Array.isArray(entry) || entry.length !== 2)
        throw Error("Invalid weight entry");
      const [id, row] = entry;
      if (
        !Number.isInteger(id) ||
        id < 0 ||
        id >= 20480 ||
        seen.has(id) ||
        !Array.isArray(row) ||
        row.length !== 32 ||
        row.some((x) => !Number.isFinite(x) || Math.abs(x) > 2)
      )
        throw Error("Invalid model weights");
      seen.add(id);
      return [id, Float32Array.from(row)];
    }),
  };
}
export function observe(run, logits, target) {
  const max = Math.max(...logits);
  run.hits += Number(logits.indexOf(max) === target);
  run.loss +=
    max -
    logits[target] +
    Math.log(logits.reduce((s, v) => s + Math.exp(v - max), 0));
}
export function recordPoint(run) {
  if (!run.learned || run.points.at(-1)?.[0] === run.learned) return;
  run.points.push([
    run.learned,
    run.hits / run.learned,
    run.loss / run.learned,
  ]);
  if (run.points.length > 100)
    run.points = run.points.filter((_, i) => i % 2 === 0);
}
export function sameFiles(files, list) {
  return (
    files.length === list.length &&
    files.every(
      (f, i) =>
        f.name === list[i].name &&
        f.size === list[i].size &&
        f.lastModified === list[i].lastModified,
    )
  );
}
