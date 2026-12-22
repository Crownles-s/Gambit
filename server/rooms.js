import { randomBytes } from "node:crypto";
import { Chess } from "chess.js";

const token = () => randomBytes(24).toString("hex");
const lifetime = 2 * 60 * 60 * 1000;

// Private, short-lived rooms. Only the server applies moves.
export function createRooms() {
  const rooms = new Map();
  return function request({ action, code, key, move, ply }, now = Date.now()) {
    for (const [id, r] of rooms)
      if (now - r.updated > lifetime) rooms.delete(id);
    let room = rooms.get(code),
      side;
    if (action === "create") {
      if (rooms.size >= 256) throw Error("All tables are occupied.");
      do {
        code = randomBytes(6).toString("hex").toUpperCase();
      } while (rooms.has(code));
      room = {
        board: new Chess(),
        moves: [],
        w: token(),
        b: null,
        updated: now,
        result: null,
      };
      rooms.set(code, room);
      side = "w";
    } else {
      if (!room) throw Error("Room not found or expired.");
      if (action === "join") {
        if (room.b || room.result) throw Error("Room unavailable.");
        room.b = token();
        side = "b";
        room.updated = now;
      } else {
        if (typeof key !== "string" || ![room.w, room.b].includes(key))
          throw Error("Seat unavailable.");
        side = room.w === key ? "w" : "b";
        if (action === "resign" && !room.result) {
          room.result = side === "w" ? "0-1" : "1-0";
          room.updated = now;
        } else if (action === "move") {
          if (
            !room.b ||
            room.result ||
            room.board.turn() !== side ||
            ply !== room.moves.length
          )
            throw Error("Board has changed. Wait for the next turn.");
          if (
            typeof move !== "string" ||
            !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move) ||
            !room.board.moves({ verbose: true }).some((m) => m.lan === move)
          )
            throw Error("Illegal move.");
          room.board.move(move);
          room.moves.push(move);
          room.updated = now;
          if (room.board.isGameOver())
            room.result = room.board.isCheckmate()
              ? side === "w"
                ? "1-0"
                : "0-1"
              : "1/2-1/2";
        } else if (action !== "poll" && action !== "resign")
          throw Error("Unknown action.");
      }
    }
    return {
      code,
      key: room[side],
      side,
      ready: !!room.b,
      moves: room.moves.slice(),
      result: room.result,
    };
  };
}
export function roomHandler() {
  const request = createRooms();
  return async (req, res, next) => {
    if (req.url !== "/api/room") return next();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      if (
        req.method !== "POST" ||
        !req.headers["content-type"]?.startsWith("application/json") ||
        req.headers["sec-fetch-site"] === "cross-site"
      )
        throw Error("Use the game client.");
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 2048) throw Error("Request too large.");
      }
      res.end(JSON.stringify(request(JSON.parse(body))));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: e.message }));
    }
  };
}
