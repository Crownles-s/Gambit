import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nextRelease,
  recommend,
  defaultAccent,
  normalizeAccent,
  accentInk,
} from "../src/candidate.js";
import { ratingSeries, validPresets } from "../src/advanced.js";
import { estimate } from "../src/benchmark.js";
test("manual availability check accepts only newer stable tags", () => {
  const check = (tag_name, extra = {}) =>
    nextRelease("6.9.0", { tag_name, ...extra });
  for (const tag of ["v6.10.0", "v6.9.1", "v7.0.0"])
    assert.equal(check(tag), tag);
  for (const tag of [
    null,
    "v6.8.99",
    "v6.9.0",
    "v7.0.0-alpha",
    "v7.0.0/other",
    ["v7.0.0"],
  ])
    assert.equal(check(tag), null);
  for (const flag of ["draft", "prerelease"])
    assert.equal(check("v8.0.0", { [flag]: true }), null);
});
test("accent and setup handle corrupt storage and reduced motion", () => {
  assert.equal(accentInk(defaultAccent), defaultAccent);
  assert.equal(accentInk("#000000"), "#a5a5a5");
  assert.equal(normalizeAccent("#AaB123"), "#aab123");
  for (const v of [null, {}, ["#aabbcc"], "red", "var(--color)"])
    assert.equal(normalizeAccent(v), defaultAccent);
  assert.deepEqual(recommend(2, 8, false), {
    workers: "1",
    power: "Battery",
    motion: "Off",
  });
  assert.equal(recommend(12, 8, true).motion, "Off");
});
const config = {
  Count: 1000,
  Sims: 256,
  Time: 500,
  Workers: 2,
  Elo: 1800,
  SFTime: 500,
  Depth: 0,
  Nodes: 0,
  Opening: "random",
  Version: "hybrid80",
  Color: "w",
  Speed: 0,
};
test("preset validation bounds imported settings", () => {
  const preset = { name: "Even", config };
  assert.ok(validPresets([preset]));
  assert.ok(!validPresets(Array(17).fill(preset)));
  for (const change of [{ Count: 1001 }, { Version: "unknown" }, { Time: 0 }])
    assert.ok(
      !validPresets([{ name: "Bad", config: { ...config, ...change } }]),
    );
});
test("1000 simulated games keep the same paired Elo and exclude capped pairs", () => {
  const games = Array.from({ length: 1000 }, (_, i) => ({
    point: i % 10 === 0 ? null : i % 2,
  }));
  const result = ratingSeries(config, games);
  assert.equal(result.skipped, 100);
  assert.deepEqual(result.latest, estimate(Array(400).fill(0.5), 1800));
  assert.equal(ratingSeries(config, games.slice(1)).pending, 1);
});
