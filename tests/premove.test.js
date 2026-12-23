import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { preview, possible, consume } from "../src/premove.js";
test("premoves preview future squares and play one at a time", () => {
  const b = new Chess();
  b.move("e4");
  const q = [
    { from: "g1", to: "f3", piece: "n" },
    { from: "f3", to: "g5", piece: "n" },
  ];
  assert.equal(preview(b, q).get("g5").type, "n");
  assert.equal(b.get("g1").type, "n");
  b.move("e5");
  b.move(consume(b, q));
  assert.equal(q.length, 1);
  b.move("Nc6");
  assert.equal(consume(b, q), "f3g5");
});
test("conditional pawn capture and invalid queue", () => {
  const b = new Chess();
  b.move("e4");
  const q = [
    { from: "e4", to: "d5", piece: "p" },
    { from: "b1", to: "c3", piece: "n" },
  ];
  assert.ok(possible(preview(b, []), "e4", "d5", "w"));
  b.move("d5");
  assert.equal(consume(b, [...q]), "e4d5");
  b.undo();
  b.move("e5");
  assert.equal(consume(b, q), null);
  assert.equal(q.length, 0);
});
test("castling preview and promotion", () => {
  const b = new Chess("4k3/8/8/8/8/8/8/4K2R w K - 0 1");
  const q = [{ from: "e1", to: "g1", piece: "k" }];
  assert.equal(preview(b, q).get("f1").type, "r");
  assert.equal(consume(b, q), "e1g1");
  assert.equal(
    consume(new Chess("7k/P7/8/8/8/8/8/4K3 w - - 0 1"), [
      { from: "a7", to: "a8", piece: "p", promotion: "q" },
    ]),
    "a7a8q",
  );
});
