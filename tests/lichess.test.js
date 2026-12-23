import { test } from "node:test";
import assert from "node:assert/strict";
import { events, Lichess, turn, eligible } from "../src/lichess.js";
const id = "Abcd1234";
const state = {
  type: "gameState",
  moves: "",
  wtime: 90000,
  btime: 90000,
  winc: 0,
  binc: 0,
  status: "started",
};
const full = {
  type: "gameFull",
  id,
  rated: false,
  variant: { key: "standard" },
  initialFen: "startpos",
  white: { id: "jonathan" },
  black: { id: "guest" },
  state,
  clock: { initial: 90000 },
};
const challenge = {
  id,
  rated: false,
  variant: full.variant,
  timeControl: { type: "clock", limit: 90 },
  challenger: { id: "guest" },
};
const noop = () => {};
test("Lichess streams accept split UTF-8, keepalives, CRLF and final records", async () => {
  const bytes = new TextEncoder().encode('\n{"word":"♞"}\r\n{"ok":true}');
  const body = new ReadableStream({
    start(c) {
      for (const byte of bytes) c.enqueue(new Uint8Array([byte]));
      c.close();
    },
  });
  const rows = [];
  for await (const e of events(body)) rows.push(e);
  assert.deepEqual(rows, [{ word: "♞" }, { ok: true }]);
});
test("Reject normal accounts before a stream or submission", async () => {
  const calls = [];
  const client = new Lichess("dummy", noop, noop, async (url) => {
    calls.push(url);
    return Response.json({ id: "guest" });
  });
  await assert.rejects(client.connect(), /BOT/);
  assert.deepEqual(calls, ["https://lichess.org/api/account"]);
  client.stop();
});
test("Only casual standard clock challenges qualify", () => {
  assert.ok(eligible(challenge));
  for (const p of [
    { rated: true },
    { id: "../bad" },
    { variant: { key: "atomic" } },
    { timeControl: { type: "clock", limit: 30 } },
  ])
    assert.equal(eligible({ ...challenge, ...p }), false);
  assert.equal(turn(full, state, "other"), null);
  assert.equal(turn({ ...full, rated: true }, state, "jonathan"), null);
  assert.equal(turn(full, { ...state, status: "mate" }, "guest"), null);
  assert.equal(turn(full, state, "guest").play, false);
  assert.equal(turn(full, { ...state, moves: "e2e4" }, "guest").play, true);
});
test("Opt-in, duplicate state suppression and legal moves in a streamed match", async () => {
  const calls = [];
  let computed = 0;
  const api = async (url, o) => {
    const path = new URL(url).pathname;
    calls.push(path);
    assert.equal(o.headers.Authorization, "Bearer dummy");
    assert.equal(o.redirect, "error");
    if (path === "/api/account")
      return Response.json({ id: "jonathan", title: "BOT" });
    if (path === "/api/stream/event")
      return new Response(
        JSON.stringify({ type: "challenge", challenge }) + "\n",
      );
    if (path.endsWith("/stream/" + id))
      return new Response(
        [
          full,
          state,
          { ...state, moves: "e2e4" },
          { ...state, moves: "e2e4 e7e5" },
          { ...state, status: "resign" },
        ]
          .map((x) => JSON.stringify(x))
          .join("\n"),
      );
    assert.equal(o.method, "POST");
    return Response.json({ ok: true });
  };
  const client = new Lichess(
    "dummy",
    async ({ moves }) => {
      computed++;
      return moves.length ? "g1f3" : "e2e4";
    },
    (type) => {
      if (type === "invite") {
        assert.equal(calls.length, 2);
        client.accept(id);
      }
      if (type === "finished") client.stop();
    },
    api,
  );
  await client.connect();
  assert.equal(computed, 2);
  assert.deepEqual(calls.slice(2), [
    "/api/challenge/" + id + "/accept",
    "/api/bot/game/stream/" + id,
    "/api/bot/game/" + id + "/move/e2e4",
    "/api/bot/game/" + id + "/move/g1f3",
  ]);
});
test("Disconnect cancels an in-flight reply and a stale challenge cannot be accepted", async () => {
  const client = new Lichess(
    "dummy",
    () => {
      client.stop();
      return "e2e4";
    },
    noop,
    () => assert.fail("request after disconnect"),
  );
  client.id = "jonathan";
  client.active = { id, ctrl: new AbortController() };
  await client.update(client.active, full);
  await assert.rejects(client.accept(id));
});
test("Rate limiting blocks followup requests", async () => {
  let n = 0;
  const client = new Lichess("dummy", noop, noop, async () => {
    n++;
    return new Response(null, { status: 429 });
  });
  await assert.rejects(client.api("account"));
  await assert.rejects(client.api("account"));
  assert.equal(n, 1);
  client.stop();
});
test("auto accepts only one eligible challenge and ignores duplicates", async () => {
  const calls = [];
  const client = new Lichess("test", noop, noop, async (url) => {
    calls.push(url);
    if (url.endsWith("/accept")) return Response.json({});
    return new Response(
      new ReadableStream({
        start(c) {
          c.close();
        },
      }),
    );
  });
  client.auto = true;
  const invite = (c) => client.event({ type: "challenge", challenge: c });
  invite({ ...challenge, rated: true });
  assert.equal(calls.length, 0);
  invite(challenge);
  invite(challenge);
  invite({ ...challenge, id: "Other123" });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(calls.filter((url) => url.endsWith("/accept")).length, 1);
  client.stop();
});
test("gameFinish arriving first preserves the last move and closes once", async () => {
  const notices = [];
  const client = new Lichess(
    "test",
    () => assert.fail("late move"),
    (...n) => notices.push(n),
  );
  client.id = "jonathan";
  const game = (client.active = { id, ctrl: new AbortController(), full });
  client.event({ type: "gameFinish", game: { id } });
  await client.update(game, { ...state, moves: "e2e4 e7e5" });
  const final = {
    ...state,
    status: "resign",
    winner: "black",
    moves: "e2e4 e7e5",
  };
  await client.update(game, final);
  await client.update(game, final);
  const records = notices.filter(([t]) => t === "archive");
  assert.equal(records.length, 1);
  assert.match(records[0][1].pgn, /1\. e4 e5 0-1/);
  assert.equal(client.active, null);
  client.stop();
});
