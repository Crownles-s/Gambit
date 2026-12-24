export function positionPhase(fen, book = false) {
  const [pieces, , , , , number] = fen.split(" ");
  let force = 0;
  for (const piece of pieces.toLowerCase())
    force += { q: 9, r: 5, b: 3, n: 3 }[piece] || 0;
  return force <= 14
    ? "Ending"
    : book || Number(number) <= 10
      ? "Opening"
      : "Middle";
}
