import { readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { validNet } from "../src/tree.js";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
export function decision(report, incumbent, candidate) {
  const { before, after, validation, training } = report;
  if (
    report.games !== 500 ||
    report.openings !== 250 ||
    before.sha256 !== digest(incumbent) ||
    after.sha256 !== digest(candidate) ||
    !validNet(JSON.parse(incumbent)) ||
    !validNet(JSON.parse(candidate))
  )
    throw Error("Invalid or stale experiment");
  for (const side of [before, after]) {
    if (
      side.pairs.length !== 250 ||
      side.pairs.some((p) => ![0, 0.5, 1, 1.5, 2].includes(p)) ||
      side.pairs.reduce((s, x) => s + x, 0) !== side.points ||
      side.wins + side.draws + side.losses !== 500 ||
      side.wins + side.draws / 2 !== side.points
    )
      throw Error("Invalid scores");
  }
  const [lo, hi] = training.interval;
  if (![lo, hi, training.elo].every(Number.isFinite) || lo > hi)
    throw Error("Invalid interval");
  return (
    report.passed === true &&
    after.points > before.points &&
    lo > 0 &&
    ["loss", "mse"].every(
      (k) =>
        Number.isFinite(validation[1][k]) &&
        Number.isFinite(validation[0][k]) &&
        validation[1][k] <= validation[0][k],
    )
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = process.argv[2] || "runs/491";
  const dir = process.argv[3] || "docs/v491";
  const dest = "tests/fixtures/treeWeights.json";
  const report = JSON.parse(readFileSync(dir + "/results.json"));
  const candidate = readFileSync(root + "/student.json");
  const incumbent = readFileSync(dest);
  let promote = false;
  if (decision(report, incumbent, candidate)) {
    const confirmation = JSON.parse(
      readFileSync(dir + "/confirmation/results.json"),
    );
    const levels = [1320, 1500, 1600, 1800, 2000];
    if (
      JSON.stringify(confirmation.stockfishSettings) !== JSON.stringify(levels)
    )
      throw Error("Missing confirmation levels");
    promote =
      decision(confirmation, incumbent, candidate) &&
      levels.filter(
        (x) => confirmation.after.bands[x] > confirmation.before.bands[x],
      ).length >= 3;
  }
  if (digest(readFileSync(root + "/frozen.json")) !== digest(incumbent))
    throw Error("Stale baseline");
  if (promote) {
    writeFileSync(dest + ".tmp", candidate, { flag: "wx" });
    renameSync(dest + ".tmp", dest);
  }
  // Only the two files produced by this trial are disposable.
  unlinkSync(root + "/student.json");
  unlinkSync(root + "/frozen.json");
  console.log(
    promote ? "Promoted the trained network" : "Retained the incumbent",
  );
}
