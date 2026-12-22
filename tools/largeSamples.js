import { readFileSync, openSync, writeSync, closeSync } from "node:fs";
import { FastBoard } from "./treeFast.js";
import { sample } from "../src/tree.js";
const [filename, output] = process.argv.slice(2);
const rows = readFileSync(filename, "utf8").trim().split("\n");
const out = openSync(output, "wx");
const width = 20 + 64 * 15;
const data = new Float32Array(width * 128);
let n = 0,
  positions = 0,
  games = 0;
function flush() {
  if (n) writeSync(out, Buffer.from(data.buffer, 0, n * width * 4));
  n = 0;
}

for (const line of rows) {
  for (const [i, fen, uci, reward] of JSON.parse(line)) {
    const board = new FastBoard(fen),
      moves = board.moves({ verbose: true });
    const choice = moves.findIndex((m) => m.lan === uci);
    if (choice < 0 || moves.length > 64) throw Error("Invalid decision " + i);
    const { x, features } = sample(board, moves),
      row = n * width;
    data.fill(0, row, row + width);
    data.set([i, reward, choice, moves.length, ...x], row);
    features.forEach((f, j) => data.set(f, row + 20 + j * 15));
    positions++;
    if (++n === 128) flush();
  }
  games++;
}
flush();
closeSync(out);
console.log({ games, positions });
