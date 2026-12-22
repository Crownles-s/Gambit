import bishops from "./bishops.json" with { type: "json" };
import { decompress } from "fzstd";
import data from "./endingData.json" with { type: "json" };
let bytes, pair;
function bishopProbe(board, fields) {
  const pieces = board.board().flat().filter(Boolean);
  const bs = pieces.filter((p) => p.type === "b");
  if (bs.length !== 2 || bs[0].color !== bs[1].color) return null;
  const strong = bs[0].color;
  const a = pieces.find((p) => p.type === "k" && p.color === strong),
    b = pieces.find((p) => p.type === "k" && p.color !== strong);
  if (!a || !b) return null;
  const i = index(a),
    flip = ((i & 7) > 3 ? 7 : 0) ^ (i >= 32 ? 56 : 0);
  const k = i ^ flip;
  let [c, d] = bs.map((p) => index(p) ^ flip);
  const parity = (s) => (s ^ (s >> 3)) & 1;
  if (parity(c) === parity(d)) return null;
  if (parity(c)) [c, d] = [d, c];
  const key =
    ((((Math.floor(k / 8) * 4 + (k & 7)) * 64 + (index(b) ^ flip)) * 32 +
      (c >> 1)) *
      32 +
      (d >> 1)) *
      2 +
    Number(strong !== board.turn());
  pair ??= decompress(
    Uint8Array.from(atob(bishops.data), (c) => c.charCodeAt(0)),
  );
  const code = pair[key];
  if (code === 255) return null;
  const draw =
    !code ||
    code - 1 + Number(fields[4]) > 100 ||
    board.isThreefoldRepetition();
  return {
    bishops: true,
    winner: draw ? null : strong,
    plies: draw ? null : code - 1,
  };
}
function index(p) {
  return p.square.charCodeAt(0) - 97 + (p.square[1] - 1) * 8;
}
export function probe(board) {
  const fields = board.fen().split(" ");
  if (fields[2] !== "-") return null;
  const count = fields[0].replace(/[^a-z]/gi, "").length;
  if (count === 4 && /[bB].*[bB]/.test(fields[0]))
    return bishopProbe(board, fields);
  if (count !== 3) return null;
  const pieces = board.board().flat().filter(Boolean),
    slider = pieces.find((p) => "rqp".includes(p.type));
  if (!slider) return null;
  const a = pieces.find((p) => p.type === "k" && p.color === slider.color);
  const b = pieces.find((p) => p.type === "k" && p.color !== slider.color);
  if (!a || !b) return null;
  bytes ??= decompress(
    Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0)),
  );
  const pawn = slider.type === "p";
  const square = (p) => index(p) ^ (pawn && slider.color === "b" ? 56 : 0);
  const offset =
    ((("rqp".indexOf(slider.type) * 64 + square(a)) * 64 + square(b)) * 64 +
      square(slider)) *
      2 +
    Number(board.turn() !== slider.color);
  const code = bytes[offset];
  if (code === 255) return null;
  const draw =
    !code ||
    code - 1 + Number(fields[4]) > 100 ||
    board.isThreefoldRepetition();
  return {
    pawn,
    winner: draw ? null : slider.color,
    plies: draw ? null : code - 1,
  };
}
export function endingMove(board, allowPawn = true) {
  const current = probe(board);
  if (
    !current ||
    ((current.pawn || current.bishops) && !allowPawn) ||
    board.isGameOver()
  )
    return null;
  const us = board.turn();
  let best;
  for (const m of board.moves({ verbose: true })) {
    board.move(m);
    const child = probe(board);
    board.undo();
    const distance = current.pawn && m.piece === "p" ? 0 : child?.plies;
    const score = !child?.winner
      ? 0
      : child.winner === us
        ? 100 - distance
        : distance - 100;
    if (!best || score > best.score)
      best = {
        move: m.lan,
        san: m.san,
        score,
        winner: child?.winner || null,
        pawn: current.pawn,
        plies: score ? distance + 1 : null,
      };
  }
  return best;
}
