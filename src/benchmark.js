// Treat both games in each color-reversed pair as one independent observation.
// Hoeffding's fixed-sample interval for bounded scores remains wide at small n.
export function estimate(pairs, rating) {
  if (
    !pairs.length ||
    rating < 1320 ||
    rating > 3190 ||
    !Number.isFinite(rating)
  )
    return null;
  if (pairs.some((x) => !Number.isFinite(x) || x < 0 || x > 1))
    throw Error("Invalid match score");
  return estimateTotal(
    pairs.length,
    pairs.reduce((s, x) => s + x, 0),
    rating,
  );
}
export function estimateTotal(n, points, rating) {
  const p = points / n;
  const radius = Math.sqrt(Math.log(40) / (2 * n));
  const elo = (v) =>
    v <= 0 || v >= 1
      ? null
      : Math.round(rating + 400 * Math.log10(v / (1 - v)));
  return {
    pairs: n,
    score: p,
    elo: elo(p),
    low: elo(p - radius),
    high: elo(p + radius),
  };
}
export function describe(pairs, rating, total, skipped) {
  const report = estimate(pairs, rating);
  if (!report)
    return (
      (total
        ? "No complete pairs · no Elo estimate"
        : "Benchmark · Waiting for a complete pair") +
      (skipped ? " · " + skipped + " excluded" : "")
    );
  const result =
    report.elo != null
      ? "Elo " + report.elo
      : report.score === 1
        ? "all wins"
        : "all losses";
  const ci = total
    ? " · 95% interval " + (report.low ?? "−∞") + " to " + (report.high ?? "+∞")
    : " · interim";
  return (
    "vs " +
    rating +
    " · " +
    pairs.length +
    (pairs.length === 1 ? " pair · " : " pairs · ") +
    Math.round(report.score * 100) +
    "% · " +
    result +
    ci +
    (skipped
      ? " · " + skipped + (skipped === 1 ? " pair excluded" : " pairs excluded")
      : "")
  );
}

// Find the single performance rating whose expected points match the observed
// total across the tested opponent settings. Do not average Elo conversions.
export function fitRating(bands) {
  let points = 0,
    games = 0;
  for (const { rating, n, score } of bands) {
    if (
      !Number.isFinite(rating) ||
      rating < 1320 ||
      rating > 3190 ||
      !Number.isSafeInteger(n) ||
      n <= 0 ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > n
    )
      throw Error("Invalid calibration band");
    points += score;
    games += n;
  }
  if (points === 0 || points === games) return null;
  let low = -5000,
    high = 10000;
  for (let i = 0; i < 48; i++) {
    const mid = (low + high) / 2;
    const expected = bands.reduce(
      (s, b) => s + b.n / (1 + 10 ** ((b.rating - mid) / 400)),
      0,
    );
    if (expected < points) low = mid;
    else high = mid;
  }
  return Math.round((low + high) / 2);
}
