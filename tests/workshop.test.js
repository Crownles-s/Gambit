import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { lineTree, continuations, notation } from "../src/preparation.js";
import { endPosition, decodeTable, tableClient } from "../src/syzygy.js";
const fen = "8/8/5k2/8/8/8/2P5/2K5 w - - 0 1";
const response = {
  category: "win",
  dtz: 11,
  dtm: 43,
  moves: [
    { uci: "c1b2", category: "loss" },
    { uci: "c2c3", category: "draw" },
    { uci: "a1b1", category: "win" },
  ],
};
test("Syzygy checks material, rights, side and legal moves, then inverts child outcomes", () => {
  assert.throws(() => endPosition(new Chess().fen()));
  assert.throws(() => endPosition("4k3/8/8/8/8/8/8/4K2R w K - 0 1"));
  assert.throws(() => endPosition("4k3/8/8/8/8/8/8/1K2R3 w - - 0 1"));
  const b = endPosition(fen),
    result = decodeTable(b, response);
  assert.deepEqual(
    result.moves.map((m) => [m.san, m.label]),
    [
      ["Kb2", "Win"],
      ["c3", "Draw"],
    ],
  );
  assert.equal(b.fen(), fen);
  assert.throws(() =>
    decodeTable(b, { ...response, moves: response.moves.slice(-1) }),
  );
});
test("cache and rate limit avoid duplicate network requests", async () => {
  let calls = 0;
  const get = tableClient(async (url, opts) => {
    assert.equal(opts.credentials, "omit");
    assert.equal(new URL(url).hostname, "tablebase.lichess.ovh");
    return ++calls === 1
      ? Response.json(response)
      : new Response(null, { status: 429 });
  });
  const b = endPosition(fen);
  await get(b);
  await get(b);
  assert.equal(calls, 1);
  b.move("Kb2");
  await assert.rejects(get(b), /Rate limited/);
  await assert.rejects(get(b), /Rate limited/);
  assert.equal(calls, 2);
});
test("opening trie counts catalogue continuations separately from archived results", () => {
  const book = lineTree(
    JSON.parse(readFileSync("public/openings.json")).map((r) => ({
      pgn: r[3],
    })),
  );
  const history = lineTree(
    [
      {
        versusBot: true,
        pgn: '[Event "Duel"]\n\n1. e4 c5 2. Nf3 1-0',
        outcome: "Win",
      },
      { versusBot: true, pgn: "1. e4 c5 1/2-1/2", outcome: "Draw" },
      { versusBot: false, pgn: "1. e4 c5" },
    ],
    true,
  );
  const c = continuations(book, history, ["e4"]).find((m) => m.san === "c5");
  assert.ok(c.count > 50);
  assert.equal(c.games, 2);
  assert.equal(c.points, 1.5);
  const b = new Chess();
  b.loadPgn(notation(["e4", "c5", "Nf3"]));
  assert.equal(b.turn(), "b");
});
