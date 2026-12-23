import { Chess } from "chess.js";
import { evaluatePosition, grade, variation, quality } from "./analysis.js";
export const marks = {
  Brilliant: ["!!", "#256561"],
  Great: ["!", "#425078"],
  Best: ["★", "#75601c"],
  Excellent: ["◆", "#436044"],
  Good: ["✓", "#566948"],
  Book: ["▤", "#65412b"],
  Forced: ["→", "#5b4965"],
  Inaccuracy: ["?!", "#935a1d"],
  Mistake: ["?", "#9f4222"],
  Miss: ["×", "#88384b"],
  Blunder: ["??", "#8c2930"],
};
export function parseGame(text) {
  if (
    !text.trim() ||
    text.length > 150000 ||
    (text.match(/^\[Event\s/gm) || []).length > 1
  )
    throw Error("Enter one game.");
  const game = new Chess();
  game.loadPgn(text.trim().replace(/^\uFEFF/, ""));
  const history = game.history({ verbose: true });
  if (!history.length || history.length > 600)
    throw Error("Use 1–600 half-moves.");
  return game;
}
const pieceValue = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
function offersMaterial(move) {
  const board = new Chess(move.after);
  return (
    !move.promotion &&
    board
      .moves({ verbose: true })
      .some(
        (reply) =>
          reply.to === move.to &&
          reply.captured &&
          pieceValue[move.piece] - (pieceValue[move.captured] || 0) >= 2 &&
          (!board.isAttacked(move.to, move.color) ||
            pieceValue[reply.piece] < pieceValue[move.piece]),
      )
  );
}
export function classify(before, after, played, book, forced, gap) {
  const result = grade(before, after, played, forced);
  const sign = played.color === "w" ? 1 : -1;
  if (forced) return result;
  if (book && result.loss < 3) result.verdict = "Book";
  else if (result.verdict === "Best" && sign * before.value >= -80) {
    if (offersMaterial(played) && gap >= 3) result.verdict = "Brilliant";
    else if (gap >= 12) result.verdict = "Great";
  } else if (
    result.loss >= 8 &&
    sign * before.value >= 150 &&
    sign * after.value < 70 &&
    sign * after.value >= -110
  )
    result.verdict = "Miss";
  return result;
}
export async function judge(engine, board, played, book, nodes) {
  const legal = board.moves({ verbose: true }).map((m) => m.lan);
  const forced = legal.length === 1;
  const search = async (budget, candidates) => {
    const info = await engine.search(board, { nodes: budget, candidates });
    return { ...info, ...evaluatePosition(board, info) };
  };
  let best = await search(nodes);
  let actual = best,
    gap = 0,
    other;
  if (best.move !== played.lan) {
    actual = await search(nodes, [played.lan]);
    const sign = played.color === "w" ? 1 : -1;
    if (
      (best.value - actual.value) * sign >= 75 ||
      best.score.type === "mate" ||
      (actual.value - best.value) * sign > 25
    ) {
      best = await search(nodes * 2);
      actual =
        best.move === played.lan ? best : await search(nodes * 2, [played.lan]);
    }
    if (actual.value * sign > best.value * sign) best = actual;
  } else if (!forced && !book) {
    other = await search(
      nodes,
      legal.filter((m) => m !== played.lan),
    );
    gap =
      (quality(best.value) - quality(other.value)) *
      (played.color === "w" ? 1 : -1);
  }
  board.move(played);
  const terminal = board.isGameOver();
  const after = terminal ? evaluatePosition(board) : actual;
  board.undo();
  const row = classify(best, after, played, book, forced, gap);
  return {
    ...row,
    played,
    best,
    after,
    // Named traps can include losing moves. Only exempt sound book moves.
    book: Boolean(book && row.loss < 3),
    color: played.color,
    actual,
    alternative: other
      ? variation(board, other.variation)
      : actual.move !== best.move
        ? variation(board, actual.variation)
        : [],
    line: variation(board, best.variation),
  };
}
