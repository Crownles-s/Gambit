import { decompress } from "fzstd";
import data from "./endingData.json" with { type: "json" };
let bytes;
function index(p) {
  return p.square.charCodeAt(0) - 97 + (p.square[1] - 1) * 8;
}
export function probe(board) {
  const fields = board.fen().split(" ");
  if (fields[2] !== "-" || fields[0].replace(/[^a-z]/gi, "").length !== 3)
    return null;
  const pieces = board.board().flat().filter(Boolean),
    slider = pieces.find((p) => "rq".includes(p.type));
  if (!slider) return null;
  const a = pieces.find((p) => p.type === "k" && p.color === slider.color);
  const b = pieces.find((p) => p.type === "k" && p.color !== slider.color);
  if (!a || !b) return null;
  bytes ??= decompress(
    Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0)),
  );
  const offset =
    ((((slider.type === "q" ? 64 : 0) + index(a)) * 64 + index(b)) * 64 +
      index(slider)) *
      2 +
    Number(board.turn() !== slider.color);
  const code = bytes[offset];
  if (code === 255) return null;
  const draw =
    !code ||
    code - 1 + Number(fields[4]) > 100 ||
    board.isThreefoldRepetition();
  return { winner: draw ? null : slider.color, plies: draw ? null : code - 1 };
}
export function endingMove(board) {
  const current = probe(board);
  if (!current || board.isGameOver()) return null;
  const us = board.turn();
  let best;
  for (const m of board.moves({ verbose: true })) {
    board.move(m);
    const child = probe(board);
    board.undo();
    const score = !child?.winner
      ? 0
      : child.winner === us
        ? 100 - child.plies
        : child.plies - 100;
    if (!best || score > best.score)
      best = {
        move: m.lan,
        san: m.san,
        score,
        winner: child?.winner || null,
        plies: score ? child.plies + 1 : null,
      };
  }
  return best;
}
