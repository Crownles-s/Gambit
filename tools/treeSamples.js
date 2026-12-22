import { readFileSync, openSync, writeSync, closeSync } from "node:fs";
import { FastBoard } from "./treeFast.js";
import { sample } from "../src/tree.js";
const [filename, output, offset, stride] = process.argv.slice(2);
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
for (let i = +offset; i < rows.length; i += +stride) {
  const [line, result] = JSON.parse(rows[i]),
    ucis = line.split(" "),
    board = new FastBoard();
  const winner = result === "1-0" ? "w" : result === "0-1" ? "b" : null;
  let sampled = 0;
  const selected = new Set(
    Array.from({ length: 16 }, (_, j) =>
      Math.floor(12 + ((ucis.length - 12) * (j + 0.5)) / 16),
    ),
  );
  for (let k = 0; k < ucis.length; k++) {
    const uci = ucis[k];
    const moves = board.moves({ verbose: true });
    const choice = moves.findIndex((m) => m.lan === uci);
    if (choice < 0) throw Error("Illegal move in game " + i);
    if (selected.has(k) && moves.length > 1 && moves.length <= 64) {
      const { x, features } = sample(board, moves);
      const row = n * width;
      data.fill(0, row, row + width);
      data.set(
        [
          i,
          winner ? (board.turn() === winner ? 1 : -1) : 0,
          choice,
          moves.length,
          ...x,
        ],
        row,
      );
      for (let j = 0; j < features.length; j++)
        data.set(features[j], row + 20 + j * 15);
      n++;
      positions++;
      sampled++;
      if (n === 128) flush();
    }
    board.move(moves[choice]);
  }
  if (sampled) games++;
}
flush();
closeSync(out);
console.log({ games, positions });
