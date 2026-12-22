import { asset } from "./assets.js";
import { loadPolicy } from "./policy.js";
import { replay, choose } from "./engine.js";

// Match the openings and side assignments. No Stockfish or lesson overrides.
export async function runTrial(rows, signal, notify) {
  const buffer = await (
    await fetch(asset("./policy.bin"), { signal })
  ).arrayBuffer();
  const candidate = loadPolicy(buffer),
    base = loadPolicy(buffer);
  candidate.reset(rows);
  let won = 0,
    lost = 0,
    draw = 0,
    capped = 0;
  const tally = () =>
    won +
    " wins · " +
    lost +
    " losses · " +
    draw +
    " draws · " +
    capped +
    " unfinished";
  for (const moves of [
    ["e4", "c5", "Nf3", "d6"],
    ["d4", "d5", "c4", "e6"],
  ]) {
    for (const side of ["w", "b"]) {
      const board = replay(moves);
      for (let i = 0; !board.isGameOver() && i < 100; i++) {
        if (i % 4 === 0) {
          notify(
            "Game " +
              (won + lost + draw + capped + 1) +
              " of 4 · ply " +
              i +
              " · " +
              tally(),
          );
          await new Promise((resolve) => setTimeout(resolve, 1));
          if (signal.aborted) return notify("Stopped · " + tally());
        }
        board.move(
          choose(board, board.turn() === side ? candidate : base, "gentle"),
        );
      }
      if (board.isCheckmate()) {
        if (board.turn() === side) lost++;
        else won++;
      } else if (board.isDraw()) draw++;
      else capped++;
    }
  }
  notify("Trained model · " + tally() + " · 100-ply limit");
}
