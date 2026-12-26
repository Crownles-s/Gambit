import { FastBoard } from "./fastBoard.js";
import { treeSearch } from "./tree.js";

// Fixed starts separate from the self-play trace. This is a short regression
// check, not a strength estimate. A tied match defers to held-out losses.
// Eight plies before mate in archived games 6 and 10 of docs/local60/student.pgn.
const starts = [
  "2r2rk1/3R1p1p/5Q2/3pPp2/3n4/3B1N2/1q5P/6K1 w - - 2 32",
  "6k1/4r1pp/5p2/p7/8/5n2/4p3/5K2 w - - 0 56",
];

export async function challenge(current, candidate, checkpoint, pick = treeSearch) {
  const result = { wins: 0, losses: 0, draws: 0, capped: 0 };
  for (const fen of starts) {
    for (const side of ["w", "b"]) {
      const game = new FastBoard(fen);
      for (let ply = 0; ply < 24 && !game.isGameOver(); ply++) {
        await checkpoint(result, ply);
        const model = game.turn() === side ? candidate : current;
        const { move } = pick(game, model, { simulations: 4 });
        game.move(move);
      }
      if (game.isCheckmate()) {
        if (game.turn() === side) result.losses++;
        else result.wins++;
      } else if (game.isDraw()) result.draws++;
      else result.capped++;
    }
  }
  return result;
}
