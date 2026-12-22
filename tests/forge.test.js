import test from "node:test";
import assert from "node:assert/strict";
import {
  encodeProfile,
  decodeProfile,
  observe,
  recordPoint,
  sameFiles,
} from "../src/forge.js";

test("Forge model preserves typed weights and rejects malformed imports", () => {
  const original = { games: 34, rows: [[0, new Float32Array(32).fill(0.1)]] };
  const text = encodeProfile(original);
  assert.deepEqual(decodeProfile(text), original);
  const doc = JSON.parse(text);
  for (const invalid of [
    { games: -1 },
    { format: "other" },
    { rows: [...doc.rows, ...doc.rows] },
    { rows: [[20480, doc.rows[0][1]]] },
    { rows: [[0, [1]]] },
    { rows: [[0, Array(32).fill(8)]] },
  ]) {
    assert.throws(() => decodeProfile(JSON.stringify({ ...doc, ...invalid })));
  }
});
test("Pre-update accuracy and stable loss match known logits", () => {
  const run = { learned: 2, hits: 0, loss: 0, points: [] };
  observe(run, [1000, 1000], 1);
  observe(run, [1000, 1001], 1);
  assert.equal(run.hits, 1);
  assert.ok(
    Math.abs(run.loss - Math.log(2) - Math.log(1 + Math.exp(-1))) < 1e-9,
  );
  for (let i = 2; i <= 1000; i++) {
    run.learned = i;
    recordPoint(run);
  }
  assert.ok(run.points.length <= 100);
  assert.equal(run.points.at(-1)[0], 1000);
});
test("Resume needs original file metadata in the original order", () => {
  const a = { name: "a.pgn", size: 13, lastModified: 5 },
    b = { ...a, name: "b.pgn" };
  assert.ok(sameFiles([a, b], [a, b]));
  for (const files of [
    [b, a],
    [a],
    [a, { ...b, size: 77 }],
    [a, { ...b, lastModified: 6 }],
  ])
    assert.equal(sameFiles(files, [a, b]), false);
});
