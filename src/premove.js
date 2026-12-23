// Display only. Never give the speculative position to the engine or save it.
export function preview(board, queue) {
  const map = new Map(
    board
      .board()
      .flat()
      .filter(Boolean)
      .map((p) => [p.square, p]),
  );
  for (const m of queue) {
    const p = map.get(m.from);
    if (!p) break;
    map.delete(m.from);
    map.set(m.to, { ...p, square: m.to, type: m.promotion || p.type });
    if (
      p.type === "k" &&
      Math.abs(m.from.charCodeAt(0) - m.to.charCodeAt(0)) === 2
    ) {
      const short = m.to[0] === "g",
        rank = m.from[1],
        rook = (short ? "h" : "a") + rank;
      const to = (short ? "f" : "d") + rank;
      if (map.has(rook)) {
        map.set(to, { ...map.get(rook), square: to });
        map.delete(rook);
      }
    }
  }
  return map;
}
export function possible(map, from, to, side) {
  const p = map.get(from);
  if (!p || p.color !== side || from === to) return false;
  const x = Math.abs(to.charCodeAt(0) - from.charCodeAt(0)),
    d = (+to[1] - from[1]) * (side === "w" ? 1 : -1),
    y = Math.abs(d);
  if (map.get(to)?.type === "k") return false;
  switch (p.type) {
    case "p":
      return (
        (d === 1 && x <= 1) ||
        (d === 2 && !x && from[1] === (side === "w" ? "2" : "7"))
      );
    case "n":
      return x * y === 2;
    case "b":
      return x === y;
    case "r":
      return !x || !y;
    case "q":
      return !x || !y || x === y;
    case "k":
      return (
        Math.max(x, y) === 1 ||
        (from === "e" + (side === "w" ? 1 : 8) && !y && x === 2)
      );
  }
  return false;
}
export function consume(board, queue) {
  const next = queue.shift();
  if (!next) return null;
  const legal = board
    .moves({ square: next.from, verbose: true })
    .find(
      (m) =>
        m.to === next.to &&
        m.promotion === next.promotion &&
        m.piece === next.piece,
    );
  if (!legal) queue.length = 0;
  return legal?.lan || null;
}
