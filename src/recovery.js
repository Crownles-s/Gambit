import { stopClock } from "./clock.js";
import { replay } from "./engine.js";

export function recover(rows, levels) {
  for (const [index, row] of rows.entries()) {
    if (
      !["w", "b"].includes(row?.side) ||
      !Object.hasOwn(levels, row.level) ||
      !Array.isArray(row.moves)
    )
      continue;
    try {
      const game = replay(row.moves);
      const clock = row.clock ? { ...row.clock } : null;
      if (clock) {
        if (
          ![clock.w, clock.b, clock.inc, clock.at ?? 0].every(
            (n) => Number.isFinite(n) && n >= 0,
          )
        )
          continue;
        if (clock.at != null)
          stopClock(
            clock,
            game.turn(),
            false,
            Number.isFinite(row.checkpoint) ? row.checkpoint : Date.now(),
          );
      }
      return { game, previous: { ...row, clock }, backup: index > 0 };
    } catch {
      /* An illegal move invalidates this checkpoint. */
    }
  }
  return null;
}
