import { FastBoard as Chess } from "./fastBoard.js";
import { treeSearch, update } from "./tree.js";
let answer;
self.onmessage = async ({ data: net }) => {
  if(net.reply){answer?.(net.move);return}
  const board = new Chess(),
    trace = [];
  while (!board.isGameOver() && trace.length < 160) {
    let { move, example, counts } = treeSearch(board, net, {
      simulations: 16,
      explore: trace.length < 32,
    });
    const fen=board.fen();
    if(fen.split(" ")[0].replace(/[^a-z]/gi,"").length<=7){
      const best=await new Promise(resolve=>{answer=resolve;self.postMessage({probe:fen})});
      if(best && counts.some(([lan])=>lan===best)){
        move=best;
        example.target=counts.map(([lan])=>Number(lan===move));
      }
    }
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
