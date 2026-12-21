// Small, repeatable browser-engine checks, with the same move selector as play.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { loadPolicy } from "../src/policy.js";
import { choose } from "../src/engine.js";
import { openingGame } from "../src/openings.js";

const policy = loadPolicy(
  Uint8Array.from(readFileSync("public/policy.bin")).buffer,
);
const output = process.argv[2] ?? "runs/benchmark-" + Date.now();
const level = process.argv[3] ?? "classic";
if (!["gentle", "classic"].includes(level))
  throw Error("Use gentle or classic. For Deep run tools/check_browser.py");
mkdirSync("runs", { recursive: true });
mkdirSync(output);
const puzzles = [
  [
    "Fool’s mate",
    "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
    ["d8h4"],
  ],
  ["Back rank", "6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1", ["e1e8"]],
  ["Pawn promotion", "8/P7/8/8/8/8/5K2/7k w - - 0 1", ["a7a8q", "a7a8r"]],
];
const tactics = puzzles.map(([name, fen, accepted]) => {
  const move = choose(new Chess(fen), policy, level).lan;
  return { name, fen, accepted, move, solved: accepted.includes(move) };
});
const games = [],
  records = [];
const openings = ["1. e4 e5", "1. d4 d5 2. c4 e6"];
const budgetMs = 150;
for (const pgn of openings) {
  for (const side of ["w", "b"]) {
    const { game } = openingGame(pgn);
    const names = {
      w: side === "w" ? "Jonathan" : "Capture first",
      b: side === "b" ? "Jonathan" : "Capture first",
    };
    game.setHeader("White", names.w);
    game.setHeader("Black", names.b);
    let plies = 0;
    while (!game.isGameOver() && plies < 180) {
      if (game.turn() === side) {
        game.move(choose(game, policy, level, budgetMs));
      } else {
        const moves = game.moves({ verbose: true });
        const reply =
          moves.find((m) => m.san.endsWith("#")) ??
          moves.find((m) => m.captured) ??
          moves[0];
        game.move(reply);
      }
      plies++;
    }
    const result = game.isCheckmate()
      ? game.turn() === "w"
        ? "0-1"
        : "1-0"
      : game.isDraw()
        ? "1/2-1/2"
        : "*";
    game.setHeader("Result", result);
    records.push(game.pgn());
    games.push({ pgn, side, plies, result });
  }
}
const report = {
  level,
  budgetMs,
  plyCap: 180,
  opponent: "Capture first",
  games,
  tactics,
};
writeFileSync(output + "/games.pgn", records.join("\n\n") + "\n");
writeFileSync(output + "/report.json", JSON.stringify(report, null, 2) + "\n");
console.log(output, report);
