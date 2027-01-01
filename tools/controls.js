// Historical search configurations share the incumbent's parameters.
import champion from "../tests/fixtures/treeWeights.json" with { type: "json" };
import current from "../tests/fixtures/mcts-v4.5.json" with { type: "json" };
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
export const flags34 = {
  distilled: true,
  safety: true,
  spatial34: current.spatial34,
  openings34: current.openings34,
};
export const original34 = { ...champion, ...flags34 };
export const control = { ...original34, search44: true };
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const dir = process.argv[2] || "runs/controls";
  mkdirSync(dir, { recursive: true });
  for (const [id, model] of [
    ["original", original34],
    ["control", control],
  ])
    writeFileSync(join(dir, id + ".json"), JSON.stringify(model) + "\n");
}
