import { FastBoard as Chess } from "./fastBoard.js";
import { treeSearch, update } from "./tree.js";
self.onmessage = ({ data: net }) => {
  const board = new Chess(),
    trace = [];
  while (!board.isGameOver() && trace.length < 160) {
    const { move, example } = treeSearch(board, net, {
      simulations: 16,
      explore: trace.length < 32,
    });
    trace.push({ ...example, side: board.turn() });
    board.move(move);
    self.postMessage({ ply: trace.length, san: move });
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
    update(net, row, net.search44 ? 0.0003 : 0.007);
  }
  net.games++;
  self.postMessage({
    net,
    result: winner
      ? winner === "w"
        ? "White wins"
        : "Black wins"
      : board.isDraw()
        ? "Draw"
        : "Move cap · policy update only",
  });
};
