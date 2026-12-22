import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import * as zlib from "node:zlib";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { loadPolicy } from "../src/policy.js";
import { pgnReader, streamGames, studyGame } from "../src/database.js";

const pgn =
  '[Event "One"]\r\n[Result "1-0"]\r\n\r\n1.e4 $12 e5 {1-0}\r\n2.Nf3 (2.d4 (2.a4) exd4) Nc6 1-0\n\n1.d4 d5 *';
test("PGN survives arbitrary chunk boundaries, annotations and CRLF", () => {
  const rows = [];
  const feed = pgnReader((m, r) => rows.push([m, r]), assert.fail);
  for (const c of pgn) feed(c);
  feed("", true);
  assert.deepEqual(rows, [
    [["e4", "e5", "Nf3", "Nc6"], "1-0"],
    [["d4", "d5"], "*"],
  ]);
});
test("read multiple formats without loading an entire file into a string", async () => {
  for (const [ext, compress] of [
    ["pgn", (x) => x],
    ["pgn.gz", gzipSync],
    ["pgn.zst", zlib.zstdCompressSync],
  ]) {
    if (!compress) continue;
    const file = new File([compress(Buffer.from(pgn))], "games." + ext);
    let n = 0;
    await streamGames(
      file,
      () => n++,
      assert.fail,
      () => {},
    );
    assert.equal(n, 2);
  }
});
test("reject illegal games before learning and reload the updated weights", () => {
  const b = readFileSync("public/policy.bin");
  const policy = loadPolicy(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );
  const board = new Chess(),
    moves = board.moves({ verbose: true });
  const before = policy(board, moves);
  assert.throws(() => studyGame(policy, ["e4", "bad"], "1-0"));
  assert.equal(policy.snapshot().length, 0);
  assert.ok(studyGame(policy, ["e4", "c5"], "1-0"));
  const after = policy(board, moves);
  const i = moves.findIndex((m) => m.lan === "e2e4");
  assert.ok(after[i] > before[i]);
  const rows = policy.snapshot();
  policy.reset();
  assert.deepEqual(policy(board, moves), before);
  policy.reset(rows);
  assert.deepEqual(policy(board, moves), after);
});
