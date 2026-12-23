import { Chess } from "chess.js";
import { lesson } from "./coach.js";

export function phase(row) {
  const [pieces, , , , , number] = row.played.before.split(" ");
  let force = 0;
  for (const piece of pieces.toLowerCase())
    force += { q: 9, r: 5, b: 3, n: 3 }[piece] || 0;
  return force <= 14
    ? "Ending"
    : row.book || Number(number) <= 10
      ? "Opening"
      : "Middle";
}
export function turningPoints(rows, color) {
  return rows
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) =>
        (!color || row.color === color) &&
        !row.book &&
        row.verdict !== "Forced" &&
        row.loss >= 3 &&
        row.best.move !== row.played.lan,
    )
    .sort((a, b) => b.row.loss - a.row.loss || a.index - b.index);
}
const prompts = {
  Checkmate: "Count every escape square before you give check.",
  Fork: "Look for a square that attacks two pieces at once.",
  Pin: "Look along the line from the enemy king through a defender.",
  Skewer: "Attack the more valuable piece to uncover the target behind it.",
  Check: "Look for a forcing check and test each legal reply.",
  Castling: "Can you bring a rook into play while moving your king to safety?",
  Promotion: "Check whether a pawn can reach the last rank.",
  Capture: "Compare captures and count the recaptures before committing.",
};
export function hint(puzzle) {
  const b = new Chess(puzzle.fen);
  const best = b.move(puzzle.answer);
  return (
    prompts[puzzle.tag] ||
    "Start with the " +
      { p: "pawn", k: "king", q: "queen", r: "rook", b: "bishop", n: "knight" }[
        best.piece
      ] +
      " on " +
      best.from +
      ". Compare its safe destinations."
  );
}
export function diagnosis(row) {
  const info = lesson(row);
  let theme = info.tag;
  if (info.reply) {
    const reply = new Chess(row.played.after).move(info.reply);
    if (reply.san.endsWith("#")) theme = "Mate defence";
    else if (reply.captured && reply.to === row.played.to) theme = "Recaptures";
  }
  const advice =
    theme === "Mate defence"
      ? "Before you move, check every enemy check and count your king’s exits."
      : theme === "Recaptures"
        ? "Count the defenders of " +
          row.played.to +
          " before you commit a piece there."
        : prompts[theme] ||
          hint({ fen: row.played.before, answer: row.best.move, tag: theme });
  return { theme, advice };
}
export function schedule(task, clean, now = Date.now()) {
  const level = clean ? Math.min(5, (task.level || 0) + 1) : 0;
  task.level = level;
  task.due = now + [10 / 1440, 1, 3, 7, 14, 30][level] * 86400000;
  task.attempts = (task.attempts || 0) + 1;
  if (clean) task.clean = (task.clean || 0) + 1;
}
export function priority(tasks, now = Date.now()) {
  return [...tasks].sort((a, b) => {
    const rank = (t) => (!t.attempts ? 1 : t.due <= now ? 0 : 2);
    return (
      rank(a) - rank(b) ||
      (a.due || 0) - (b.due || 0) ||
      (b.loss || 0) - (a.loss || 0)
    );
  });
}
