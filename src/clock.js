export function startClock(preset, now = Date.now()) {
  if (!preset) return null;
  const [seconds, inc] = preset.split("+").map(Number);
  return {
    w: seconds * 1000,
    b: seconds * 1000,
    inc: inc * 1000,
    preset,
    at: now,
  };
}
export function remaining(clock, who, turn, now = Date.now()) {
  return Math.max(
    0,
    clock[who] -
      (who === turn && clock.at != null ? Math.max(0, now - clock.at) : 0),
  );
}
export function stopClock(clock, turn, moved = false, now = Date.now()) {
  if (!clock) return true;
  clock[turn] = remaining(clock, turn, turn, now);
  clock.at = null;
  if (!clock[turn]) return false;
  if (moved) clock[turn] += clock.inc;
  return true;
}
export function clockText(ms) {
  const sec = Math.ceil(ms / 1000);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
export function canMate(board, color) {
  const pieces = board
    .board()
    .flat()
    .filter((p) => p && p.type !== "k");
  const own = pieces.filter((p) => p.color === color);
  if (!own.length || board.isInsufficientMaterial()) return false;
  if (
    own.length === 1 &&
    own[0].type === "n" &&
    pieces.every((p) => p.color === color || p.type === "q")
  )
    return false;
  return true;
}
