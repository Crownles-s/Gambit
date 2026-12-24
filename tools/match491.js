import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

import { FastBoard } from "./treeFast.js";
import { treeSearch, validNet } from "../src/tree.js";
import { loadPolicy } from "../src/policy.js";
import { endingMove } from "../src/endings.js";

const [weights, out, offset = "0", stride = "1"] = process.argv.slice(2);
const net = JSON.parse(readFileSync(weights));
if (!validNet(net)) throw Error("Invalid weights");
const buf = readFileSync("public/policy.bin");
const policy = loadPolicy(
  buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
);
const fixtures = JSON.parse(readFileSync("docs/v491/fixtures.json"));
const confirm = process.env.GAMBIT_CONFIRM === "1";
const levels = confirm ? [1320, 1500, 1600, 1800, 2000] : [1400];
mkdirSync(out, { recursive: true });
const sf = spawn(
  process.execPath,
  ["node_modules/stockfish/bin/stockfish-19-lite-single.js"],
  { stdio: ["pipe", "pipe", "inherit"] },
);
const send = (s) => sf.stdin.write(s + "\n");
const iter = createInterface({ input: sf.stdout })[Symbol.asyncIterator]();
async function until(prefix) {
  for (;;) {
    const { value, done } = await iter.next();
    if (done) throw Error("Engine stopped");
    if (value.startsWith(prefix)) return value;
  }
}
try {
  send("uci");
  await until("uciok");
  for (const [key, value] of [
    ["Hash", 16],
    ["UCI_Elo", 1400],
    ["UCI_LimitStrength", "true"],
  ])
    send("setoption name " + key + " value " + value);
  for (let i = +offset; i < fixtures.length * 2; i += +stride) {
    const filename = out + "/" + String(i + 1).padStart(3, "0") + ".json";
    if (existsSync(filename)) continue;
    const [eco, name, line] = fixtures[i >> 1],
      game = new FastBoard();
    game.loadPgn(line);
    const moves = game.history({ verbose: true }).map((m) => m.lan);
    const opening = moves.length;

    const color = i % 2 ? "b" : "w";
    // Trial settings are native UCI ratings, independent of the duel menu.
    const elo = levels[(i >> 1) % levels.length];
    if (confirm) send("setoption name UCI_Elo value " + elo);
    send("ucinewgame");
    send("isready");
    await until("readyok");
    while (!game.isGameOver()) {
      let m;
      if (game.turn() === color)
        m = (
          endingMove(game, false) ||
          treeSearch(game, net, { simulations: 8, policy })
        ).move;
      else {
        send("position startpos moves " + moves.join(" "));
        send("go nodes " + 500);
        m = (await until("bestmove ")).split(" ")[1];
      }
      const raw = game._moves().find((r) => game.algebraicMove(r) === m);
      if (!raw) throw Error("Illegal move " + m);
      game.move({ raw });
      moves.push(m);
    }
    if (!game.isGameOver()) throw Error("Terminal mismatch");
    const result = game.isCheckmate()
      ? game.turn() === "w"
        ? "0-1"
        : "1-0"
      : "1/2-1/2";
    const score = game.isCheckmate() ? Number(game.turn() !== color) : 0.5;
    const jon = "Jonathan MCTS",
      fish = "Stockfish 19 Lite " + elo;
    for (const [k, v] of Object.entries({
      Event: "Gambit paired match",
      Round: String(i + 1),
      White: color === "w" ? jon : fish,
      Black: color === "b" ? jon : fish,
      Result: result,
      ECO: eco,
      Opening: name,
    }))
      game.setHeader(k, v);
    writeFileSync(
      filename,
      JSON.stringify({
        round: i + 1,
        color,
        score,
        result,
        opening,
        plies: moves.length,
        pgn: game.pgn(),
      }),
    );
    console.log(i + 1, score, moves.length);
  }
} finally {
  sf.kill();
}
