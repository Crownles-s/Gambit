import test from "node:test";
import assert from "node:assert/strict";
import { searchCommand } from "../src/stockfish.js";
import {
  validSetup,
  sideAt,
  openingOrder,
  ratingSeries,
  breakdown,
  validateRun,
  accumulate,
  initialStats,
} from "../src/advanced.js";

const config = {
  Count: 5,
  Color: "b",
  Sims: 256,
  Time: 2000,
  Workers: 4,
  Version: "hybrid80",
  SFTime: 2000,
  Depth: 18,
  Nodes: 0,
  Elo: 2000,
  Opening: "random",
  Speed: 0,
};

test("advanced time, node and depth caps share one UCI search", () => {
  assert.equal(
    searchCommand({ ms: 2000, nodes: 25000, depth: 18 }),
    "go movetime 2000 nodes 25000 depth 18",
  );
  assert.equal(
    searchCommand({ ms: 2000, nodes: 0, depth: 0 }),
    "go movetime 2000",
  );
  assert.equal(searchCommand({ nodes: 8000 }), "go nodes 8000");
  assert.throws(() => searchCommand({ depth: -1 }));
  assert.throws(() => searchCommand({}));
});
test("advanced settings bound effort and reverse each opening, including an odd final game", () => {
  assert.ok(validSetup(config));
  for (const invalid of [
    { Count: 0 },
    { Nodes: -1 },
    { Elo: 500 },
    { Time: Infinity },
    { Workers: 1.5 },
    { Version: "cnn72" },
  ])
    assert.ok(!validSetup({ ...config, ...invalid }));
  const order = openingOrder(config, 3, () => 0);
  assert.deepEqual(order, [1, 1, 2, 2, 0]);
  assert.deepEqual(
    order.map((_, i) => sideAt(config, i)),
    ["b", "w", "b", "w", "b"],
  );
  const single = { ...config, Color: "white", Opening: "ordered" };
  assert.deepEqual(openingOrder(single, 3), [0, 1, 2, 0, 1]);
  assert.equal(sideAt(single, 3), "w");
});
test("unfinished pairs and an extra game never bias the paired estimate", () => {
  const games = [1, 0, null, 0.5, 1].map((point, i) => ({
    point,
    side: sideAt(config, i),
  }));
  const { latest, curve, skipped, pending } = ratingSeries(config, games);
  assert.equal(latest.elo, 2000);
  assert.deepEqual([curve.length, skipped, pending], [1, 1, 1]);
  const solo = ratingSeries({ ...config, Color: "black" }, games);
  assert.equal(solo.latest.pairs, 4);
  assert.equal(solo.latest.score, 0.625);
  assert.equal(ratingSeries(config, games.slice(0, 1)).latest, undefined);
  assert.deepEqual(
    breakdown(games, "side").find((r) => r.key === "b"),
    { key: "b", n: 2, points: 2, capped: 1 },
  );
});
test("recovery validates the complete opening schedule, settings, game and statistics", () => {
  const stat = initialStats();
  accumulate(stat, { tacticalNodes: 600, depth: 4, visits: 120 }, 200);
  assert.deepEqual(stat, {
    nodes: 600,
    moves: 1,
    depth: 4,
    ms: 200,
    visits: 120,
  });
  const saved = {
    config,
    order: [0, 0, 1, 1, 2],
    stats: [stat, initialStats()],
    games: [
      { side: "b", point: 1, opening: "A", phase: "Ending", duration: 1000 },
    ],
    model: "model",
    archive: ["pgn"],
  };
  assert.ok(validateRun(saved, 3));
  for (const partial of [
    { order: [0, 1, 1, 1, 2] },
    { archive: [] },
    { stats: [{}, {}] },
    { games: [{ ...saved.games[0], side: "w" }] },
  ])
    assert.ok(!validateRun({ ...saved, ...partial }, 3));
});
