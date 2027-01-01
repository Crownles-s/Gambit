import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { validNet, treeSearch, update } from "../src/tree.js";
import { spawnSync } from "node:child_process";
import champion from "./fixtures/treeWeights.json" with { type: "json" };
const archive = spawnSync("git", ["show", "v4.5.0:models/mcts-v3.2.json"]);
const residual =
  archive.status === 0
    ? JSON.parse(archive.stdout)
    : {
        ...champion,
        blocks: Array.from({ length: 3 }, () =>
          Array.from({ length: 16 }, () => Array(16).fill(0)),
        ),
      };
import results from "../docs/residual/results.json" with { type: "json" };

test("Residual self-play adapts the heads and freezes the trunk", () => {
  const n = structuredClone(residual);
  assert.ok(validNet(n));
  const b = new Chess();
  const { move, example } = treeSearch(b, n, { simulations: 20 });
  assert.ok(b.move(move));
  update(n, { ...example, reward: 1 });
  assert.deepEqual(n.trunk, residual.trunk);
  assert.deepEqual(n.blocks, residual.blocks);
  assert.notDeepEqual(n.value, residual.value);
  assert.notDeepEqual(n.policy, residual.policy);
  n.blocks[0].pop();
  assert.equal(validNet(n), false);
});
test("Both match sheets total 500 games and the gate retains the expected weights", () => {
  for (const key of ["before", "challenger"]) {
    const r = results[key];
    const games = readFileSync("docs/residual/" + key + ".pgn", "utf8")
      .trim()
      .split(/\r?\n\r?\n(?=\[Event )/);
    assert.equal(games.length, 500);
    assert.equal(r.wins + r.losses + r.draws, 500);
    assert.equal(r.points, r.wins + r.draws / 2);
    assert.equal(
      r.points,
      Object.values(r.levels).reduce((a, b) => a + b),
    );
  }
  const { promoted, interval, improved } = results.change;
  assert.equal(promoted, interval[0] > 0 && improved >= 3);
  const hash = (path) =>
    createHash("sha256").update(readFileSync(path)).digest("hex");
  if (archive.status === 0)
    assert.equal(
      createHash("sha256").update(archive.stdout).digest("hex"),
      results.challenger.sha256,
    );
  assert.equal(
    hash("docs/residual/champion.json"),
    results[promoted ? "challenger" : "before"].sha256,
  );
});
