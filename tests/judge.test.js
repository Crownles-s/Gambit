import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { classify, parseGame, marks } from "../src/judge.js";
import { Lessons } from "../src/memory.js";
test("Game parser accepts SAN, annotated PGN and rejects invalid input", () => {
  assert.equal(parseGame("1. e4 e5 2. Nf3").history().length, 3);
  assert.equal(
    parseGame('[White "D"]\n\n1. e4 {comment} e5 *').getHeaders().White,
    "D",
  );
  assert.throws(() => parseGame("1. e4 Lh9"));
  assert.throws(() => parseGame(""));
});
test("Verified corrections replace a known bad choice and survive shallower analysis", () => {
  const s = new Lessons([]),
    g = new Chess();
  const old = { move: "f2f3", depth: 21, nodes: 250000, full: true };
  s.learn(g, old);
  assert.ok(
    s.learn(g, {
      ...old,
      move: "e2e4",
      depth: 15,
      correction: true,
      replaces: "f2f3",
    }),
  );
  assert.equal(s.learn(g, { ...old, depth: 16 }), false);
  assert.equal(new Lessons(s.list()).lookup(g), "e2e4");
});
test("Classification distinguishes a sacrifice, a sole strong move and a miss", () => {
  const g = parseGame("1. e4 e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. Nxe5");
  const move = g.history({ verbose: true }).at(-1);
  const best = { move: move.lan, value: 100 };
  assert.equal(
    classify(best, best, move, false, false, 5).verdict,
    "Brilliant",
  );
  const first = new Chess().move("e4");
  assert.equal(
    classify({ ...best, move: first.lan }, best, first, false, false, 14)
      .verdict,
    "Great",
  );
  assert.equal(
    classify({ move: "d2d4", value: 200 }, { value: 0 }, first, false, false, 0)
      .verdict,
    "Miss",
  );
  assert.equal(new Set(Object.values(marks).map((x) => x[0])).size, 11);
});
