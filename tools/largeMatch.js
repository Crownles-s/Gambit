import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { Chess } from "chess.js";
import { FastBoard } from "./treeFast.js";
import { treeSearch, validNet } from "../src/tree.js";
import { loadPolicy } from "../src/policy.js";
import { endingMove } from "../src/endings.js";
import { limits } from "../src/strength.js";
const [weights, out, offset = "0", stride = "1"] = process.argv.slice(2);
const net = JSON.parse(readFileSync(weights));
if (!validNet(net)) throw Error("Invalid weights");
const buf = readFileSync("public/policy.bin");
const policy = loadPolicy(
  buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
);
const fixtures = JSON.parse(readFileSync("docs/mcts/fixtures.json"));
const { elo, nodes } = limits(Number(process.env.ELO));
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
    ["UCI_Elo", elo],
    ["UCI_LimitStrength", "true"],
  ])
    send("setoption name " + key + " value " + value);
  for (let i = +offset; i < fixtures.length * 2; i += +stride) {
    const filename = out + "/" + String(i + 1).padStart(3, "0") + ".json";
    if (existsSync(filename)) continue;
    const [eco, name, line] = fixtures[i >> 1],
      b = new FastBoard(),
      game = new Chess();
    game.loadPgn(line);
    const moves = game.history({ verbose: true }).map((m) => m.lan);
    const opening = moves.length;
    for (const m of moves) b.move(m);
    const color = i % 2 ? "b" : "w";
    send("ucinewgame");
    send("isready");
    await until("readyok");
    while (!b.isGameOver()) {
      let m;
      if (b.turn() === color)
        m = (
          endingMove(b, false) ||
          treeSearch(b, net, { simulations: 40, policy })
        ).move;
      else {
        send("position startpos moves " + moves.join(" "));
        send("go nodes " + Math.min(nodes, 3000));
        m = (await until("bestmove ")).split(" ")[1];
      }
      game.move(m);
      b.move(m);
      moves.push(m);
      if (game.fen() !== b.fen()) throw Error("Position mismatch");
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
