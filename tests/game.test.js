import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { encode, loadPolicy, moveIndex } from "../src/policy.js";
import { choose, replay } from "../src/engine.js";
import { indexBook, key, identify, openingGame } from "../src/openings.js";

const rows = JSON.parse(readFileSync("public/openings.json"));
const book = indexBook(rows);
const policy = loadPolicy(
  Uint8Array.from(readFileSync("public/policy.bin")).buffer,
);

test("Every catalogue entry replays to the exact indexed position with the user to move", () => {
  assert.equal(rows.length, 3865);
  for (const [fen, eco, name, pgn] of rows) {
    const { game, side, startPly, mate } = openingGame(pgn);
    assert.equal(mate ? key(mate.after) : key(game.fen()), fen, name);
    assert.equal(side, game.turn());
    assert.equal(side, startPly % 2 ? "b" : "w");
    assert.ok(game.moves().length);
    assert.ok(
      book.get(fen).some((line) => line.name === name && line.eco === eco),
    );
  }
});

test("Opening recognition follows transpositions, the last match and undo", () => {
  const original = replay(["d4", "d5", "c4", "e6", "Nc3", "Nf6"]);
  const other = replay(["d4", "Nf6", "c4", "e6", "Nc3", "d5"]);
  const match = identify(original, book);
  assert.equal(match.ply, 6);
  assert.deepEqual(identify(other, book), match);
  other.move("h4");
  assert.deepEqual(identify(other, book), match);
  other.undo();
  assert.deepEqual(identify(other, book), match);
});

test("Browser inference agrees with reference PyTorch scores", () => {
  const fixtures = JSON.parse(readFileSync("tests/torch.json"));
  for (const [line, expected] of fixtures) {
    const game = replay(line);
    const moves = game.moves({ verbose: true }),
      scores = policy(game, moves);
    for (const [i, move] of moves.entries())
      assert.ok(Math.abs(scores[i] - expected[move.lan]) < 0.0001, move.lan);
  }
});
test("Handles EP, promotions, mate and stalemate", () => {
  assert.equal(encode(replay(["e4"]))[17 * 64 + 44], 1);
  const position = new Chess("7k/P7/8/8/8/8/8/7K w - - 0 1");
  const promotions = position
    .moves({ verbose: true })
    .filter((m) => m.promotion);
  assert.equal(new Set(promotions.map(moveIndex)).size, 4);
  const board = replay(["f3", "e5", "g4"]);
  assert.equal(choose(board, policy).lan, "d8h4");
  const stalemate = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
  assert.equal(choose(stalemate, policy), null);
});
test("All levels return legal moves and preserve the supplied position, even at timeout", () => {
  const game = replay(["d4", "d5", "c4"]);
  const fen = game.fen();
  for (const level of ["gentle", "classic", "deep"]) {
    for (const budget of [0, 70]) {
      const chosen = choose(game, policy, level, budget);
      assert.ok(game.moves().includes(chosen.san));
      assert.equal(game.fen(), fen);
    }
  }
});
