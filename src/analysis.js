import { Chess } from "chess.js";
import reference from "../docs/calibration.json" with { type: "json" };

// Scores are always stored in White's perspective. Only the loss is mover-relative.
export function evaluatePosition(game, result) {
  const sign = game.turn() === "w" ? 1 : -1;
  if (game.isCheckmate()) return { value: -sign * 100000, label: "Mate" };
  if (game.isDraw()) return { value: 0, label: "Draw" };
  if (!result?.score) throw Error("No engine score");
  const { type, value } = result.score;
  const white = sign * value;
  if (type === "mate")
    return {
      value: Math.sign(white) * 100000,
      label: (white > 0 ? "+" : "−") + "M" + Math.abs(white),
    };
  return {
    value: white,
    label: (white > 0 ? "+" : "") + (white / 100).toFixed(2),
  };
}
export const quality = (cp) => 100 / (1 + Math.exp(-cp / 240));
export function variation(game, moves) {
  const board = new Chess(game.fen());
  const line = [];
  for (const move of moves) {
    try {
      line.push(board.move(move).san);
    } catch {
      break;
    }
  }
  return line;
}
export function grade(before, after, played, forced) {
  const exact = played.lan === before.move;
  const loss =
    exact || forced
      ? 0
      : Math.max(
          0,
          (quality(before.value) - quality(after.value)) *
            (played.color === "w" ? 1 : -1),
        );
  const verdict = forced
    ? "Forced"
    : exact
      ? "Best"
      : loss < 1
        ? "Excellent"
        : loss < 3
          ? "Good"
          : loss < 8
            ? "Inaccuracy"
            : loss < 17
              ? "Mistake"
              : "Blunder";
  return { loss, verdict };
}
export function summarize(records, color) {
  const rows = records.filter(
    (r) => r.color === color && r.verdict !== "Forced",
  );
  const eligible = rows.filter((r) => !r.book);
  const count = eligible.length,
    total = rows.length;
  if (!total) return { count, total };
  const result = {
    count,
    total,
    loss: rows.reduce((sum, r) => sum + r.loss, 0) / total,
    errors: rows.filter((r) => r.loss >= 8).length,
  };
  if (count < 8) return result;
  const loss = eligible.reduce((sum, r) => sum + r.loss, 0) / count;
  const { levels, means } = reference;
  // Use broad bands. Adjacent presets have overlapping loss distributions.
  if (loss > means[0]) result.band = "below 1,500";
  else if (loss <= means.at(-1)) result.band = "2,800+";
  else {
    let i = 1;
    while (loss < means[i]) i++;
    const mix = (means[i - 1] - loss) / (means[i - 1] - means[i]);
    const point =
      Math.round((levels[i - 1] + mix * (levels[i] - levels[i - 1])) / 100) *
      100;
    const margin = count < 20 ? 450 : 300;
    result.band =
      Math.max(1000, point - margin) + "–" + Math.min(3200, point + margin);
  }
  return result;
}

// Both scores come from searches of the same position, for the same side.
export function shouldOverride(best, candidate) {
  if (!best || !candidate) return false;
  if (best.type === "mate" && best.value > 0)
    return (
      candidate.type !== "mate" ||
      candidate.value <= 0 ||
      candidate.value > best.value
    );
  if (candidate.type === "mate" && candidate.value < 0)
    return (
      best.type !== "mate" || Math.abs(best.value) > Math.abs(candidate.value)
    );
  return (
    best.type === "cp" &&
    candidate.type === "cp" &&
    best.value - candidate.value >= 65
  );
}
