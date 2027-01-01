import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { Chess } from "chess.js";
import { newNet, sample, update, treeSearch, validNet } from "../src/tree.js";
const [
  games = "8",
  output = "runs/tree.json",
  base = "tests/fixtures/treeWeights.json",
  visits = "16",
] = process.argv.slice(2);
if (
  ![games, visits].every((v) => Number.isSafeInteger(+v) && +v > 0) ||
  existsSync(output)
)
  throw Error("Choose positive games and simulations and a new output path.");
mkdirSync("runs", { recursive: true });
let seed = 42;
const rng = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const records = readFileSync("docs/selfplay.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s));
const net = base === "new" ? newNet(rng) : JSON.parse(readFileSync(base));
if (!validNet(net)) throw Error("Invalid network");
if (base === "new") {
  const samples = [];
  for (const record of records.slice(0, 36)) {
    const b = new Chess(record.start);
    for (const lan of record.moves) {
      const moves = b.moves({ verbose: true });
      samples.push({
        ...sample(b, moves),
        target: moves.map((m) => +(m.lan === lan)),
        reward:
          record.result === "*"
            ? null
            : record.result === "1/2-1/2"
              ? 0
              : (record.result === "1-0") === (b.turn() === "w")
                ? 1
                : -1,
      });
      b.move(lan);
    }
  }
  for (let e = 0; e < 6; e++) {
    for (let i = samples.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [samples[i], samples[j]] = [samples[j], samples[i]];
    }
    for (const item of samples) update(net, item, 0.022 / (1 + e * 0.25));
  }
  console.log("Warm start", samples.length);
}
for (let g = 0; g < +games; g++) {
  const record = records[net.games % 36],
    board = new Chess(record.start);
  const trace = [];
  while (!board.isGameOver() && trace.length < 160) {
    const { move, example } = treeSearch(board, net, {
      simulations: +visits,
      explore: trace.length < 32,
      rng,
    });
    trace.push({ ...example, side: board.turn() });
    board.move(move);
  }
  const winner = board.isCheckmate()
    ? board.turn() === "w"
      ? "b"
      : "w"
    : null;
  for (const row of trace.reverse()) {
    row.reward = winner
      ? row.side === winner
        ? 1
        : -1
      : board.isDraw()
        ? 0
        : null;
    update(net, row, 0.007);
  }
  net.games++;
  console.log(
    net.games,
    trace.length,
    winner || (board.isDraw() ? "draw" : "capped"),
  );
  writeFileSync(output, JSON.stringify(net) + "\n");
}
