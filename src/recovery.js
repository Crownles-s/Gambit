import { stopClock } from "./clock.js";
import { replay } from "./engine.js";

export function duelRows(storage, scope) {
  const history = storage.read(scope("checkpoints"));
  const primary = storage.read(scope("game"));
  const mirror = storage.read(scope("recovery"));
  return [
    ...(mirror?.checkpoint > primary?.checkpoint
      ? [null, mirror, primary]
      : [primary, mirror]),
    ...(Array.isArray(history) ? history.slice(0, 3) : []),
  ];
}

export function saveDuel(storage, scope, snapshot) {
  const previous = storage.read(scope("recovery"));
  let rotated = true;
  if (
    Array.isArray(previous?.moves) &&
    (previous.startFen !== snapshot.startFen ||
      JSON.stringify(previous.moves) !== JSON.stringify(snapshot.moves))
  ) {
    const history = storage.read(scope("checkpoints"));
    rotated = storage.write(scope("checkpoints"), [
      previous,
      ...(Array.isArray(history) ? history.slice(0, 2) : []),
    ]);
  }
  const primary = storage.write(scope("game"), snapshot);
  const mirror = storage.write(scope("recovery"), snapshot);
  return !!(primary && mirror && rotated);
}

export function recover(rows, levels) {
  for (const [index, row] of rows.entries()) {
    if (
      !["w", "b"].includes(row?.side) ||
      !Object.hasOwn(levels, row.level) ||
      !Array.isArray(row.moves)
    )
      continue;
    try {
      const game = replay(row.moves, undefined, row.startFen);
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
