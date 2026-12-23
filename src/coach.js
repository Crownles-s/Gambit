import { Chess } from "chess.js";
const worth = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const names = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const files = "abcdefgh";
function step(sq, dx, dy) {
  const file = files.indexOf(sq[0]) + dx,
    rank = Number(sq[1]) + dy;
  return files[file] && rank > 0 && rank < 9 ? files[file] + rank : null;
}
// Only describe geometry visible on the resulting board. A fork need not
// win material if the defending side has a forcing response.
export function motif(move) {
  const b = new Chess(move.after),
    sq = move.to,
    p = b.get(sq);
  if (b.isCheckmate()) return "Checkmate";
  if (!p) return "";
  if ("brq".includes(p.type)) {
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      if (p.type !== "q" && (p.type === "r") === !!(x * y)) continue;
      let target = sq,
        front;
      while ((target = step(target, x, y))) {
        const t = b.get(target);
        if (!t) continue;
        if (t.color === p.color) break;
        if (!front) {
          front = t;
          continue;
        }
        if (t.type === "k") return "Pin";
        if (worth[front.type] > worth[t.type] && t.type !== "p")
          return "Skewer";
        break;
      }
    }
  }
  const targets = b
    .board()
    .flat()
    .filter(
      (t) =>
        t &&
        t.color !== p.color &&
        t.type !== "p" &&
        b.attackers(t.square, p.color).includes(sq),
    );
  if (targets.length >= 2) return "Fork";
  if (move.promotion) return "Promotion";
  if (move.san.includes("+")) return "Check";
  if (move.captured) return "Capture";
  if (move.san.startsWith("O-O")) return "Castling";
  return "Position";
}
export function lesson(row) {
  const board = new Chess(row.played.before),
    best = board.move(row.best.move),
    tag = motif(best);
  const benefit = {
    Pin: "It pins a piece to its king.",
    Skewer: "It lines up two targets with the more valuable piece in front.",
    Fork: "The moved piece attacks two or more pieces at once.",
    Checkmate: "The king has no escape.",
    Check: "It gives check and forces a response.",
    Promotion: "The pawn reaches the back rank.",
    Capture: "It takes the " + names[best.captured] + " on " + best.to + ".",
    Castling: "It moves the king and brings a rook into play.",
    Position:
      "Compare the continuation and the squares controlled from " +
      best.to +
      ".",
  }[tag];
  const actual = new Chess(row.played.after);
  let reply = null;
  if (row.actual?.variation?.[1])
    try {
      reply = actual.move(row.actual.variation[1]);
    } catch {}
  const same = best.lan === row.played.lan;
  let text = same
    ? "Best move · " + best.san + ". "
    : best.san + " was preferred. ";
  if (row.verdict === "Forced")
    text = "The only legal move was " + best.san + ". ";
  if (!same && reply) {
    text =
      "After " +
      row.played.san +
      ", " +
      reply.san +
      (reply.san.endsWith("#")
        ? " delivers mate. "
        : reply.captured
          ? " takes the " + names[reply.captured] + " on " + reply.to + ". "
          : reply.san.includes("+")
            ? " gives check. "
            : " is the engine reply. ") +
      text;
  }
  let reason = benefit;
  if (tag === "Fork") {
    const targets = board
      .board()
      .flat()
      .filter(
        (t) =>
          t &&
          t.color !== best.color &&
          t.type !== "p" &&
          board.attackers(t.square, best.color).includes(best.to),
      );
    reason =
      "From " +
      best.to +
      ", the " +
      names[best.piece] +
      " attacks " +
      targets
        .map((t) => "the " + names[t.type] + " on " + t.square)
        .join(" and ") +
      ".";
  } else if (tag === "Check" || tag === "Checkmate") {
    const replies = board.moves({ verbose: true });
    if (replies.length === 1)
      reason = "The only legal answer to the check is " + replies[0].san + ".";
    else if (replies.length > 1)
      reason =
        "The check leaves " +
        replies.length +
        " legal replies. " +
        (replies.some((m) => m.piece === "k")
          ? "Look at the king’s escape squares."
          : "The king cannot move, so the defender must block or capture.");
  } else if (tag === "Capture") {
    const backs = board
      .moves({ verbose: true })
      .filter((m) => m.captured && m.to === best.to);
    reason += backs.length
      ? " Test the recapture " + backs[0].san + " before counting your gain."
      : " No immediate recapture on " + best.to + " is legal.";
  }
  return { tag, text: text + reason, reply: reply?.lan };
}
export function phases(rows, color) {
  const groups = [[], [], []];
  for (const r of rows) {
    if (color && r.color !== color) continue;
    const fen = r.played.before.split(" ");
    const force = [...fen[0].toLowerCase()].reduce(
      (s, c) => s + ("qrbn".includes(c) ? worth[c] : 0),
      0,
    );
    groups[force <= 14 ? 2 : r.book || Number(fen[5]) <= 10 ? 0 : 1].push(
      r.loss,
    );
  }
  return groups
    .map(
      (g, i) =>
        ["Opening", "Middle", "Ending"][i] +
        " " +
        (g.length
          ? Math.max(0, 100 - g.reduce((a, b) => a + b, 0) / g.length).toFixed(
              1,
            ) + "%"
          : "—"),
    )
    .join(" · ");
}
