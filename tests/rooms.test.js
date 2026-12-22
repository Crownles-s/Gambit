import test from "node:test";
import assert from "node:assert/strict";
import { createRooms } from "../server/rooms.js";
test("Rooms keep private seats, check turn and legality and adjudicate mate", () => {
  const api = createRooms(),
    white = api({ action: "create" }),
    { code } = white;
  const black = api({ action: "join", code });
  assert.notEqual(white.key, black.key);
  assert.throws(() => api({ action: "join", code }));
  assert.throws(() => api({ action: "poll", code, key: "fake" }));
  assert.throws(() => api({ ...black, action: "move", move: "e7e5", ply: 0 }));
  assert.throws(() => api({ ...white, action: "move", move: "e2e6", ply: 0 }));
  for (const [ply, move] of ["f2f3", "e7e5", "g2g4", "d8h4"].entries())
    api({ ...[white, black][ply % 2], action: "move", ply, move });
  assert.equal(api({ ...white, action: "poll" }).result, "0-1");
  assert.throws(() => api({ ...white, action: "move", ply: 4, move: "e2e4" }));
});
test("Room expiry and resignation", () => {
  const api = createRooms(),
    w = api({ action: "create" }, 1),
    b = api({ action: "join", code: w.code }, 2);
  assert.equal(api({ ...w, action: "resign" }, 3).result, "0-1");
  assert.throws(() => api({ ...b, action: "poll" }, 1e8));
});
