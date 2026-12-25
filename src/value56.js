// A sparse piece-square embedding, oriented from the side to move. Flipping
// ranks preserves the castling files. Four rights and check have their own rows.
export const width = 24, inputs = 12 * 64 + 5;
const material = [1, 3.2, 3.35, 5.1, 9.4, 0];

export function encodeValue(board) {
  const side = board.turn(), active = [];
  let balance = 0;
  for (let i = 0; i < 120; i++) {
    if (i & 8) { i += 7; continue; }
    const p = board._board[i];
    if (!p) continue;
    const kind = "pnbrqk".indexOf(p.type), own = p.color === side;
    const square = ((i >> 4) * 8 + (i & 7)) ^ (side === "w" ? 56 : 0);
    active.push((kind + (own ? 0 : 6)) * 64 + square);
    balance += (own ? 1 : -1) * material[kind];
  }
  for (const color of ["w", "b"]) {
    const offset = side === color ? 768 : 770;
    const rights = board.getCastlingRights(color);
    if (rights.k) active.push(offset);
    if (rights.q) active.push(offset + 1);
  }
  if (board.inCheck()) active.push(772);
  return { active, balance };
}

export function valueLogit(net, { active, balance }, hidden = new Float64Array(width)) {
  hidden.set(net.bias);
  for (const index of active) {
    const start = index * width;
    for (let i = 0; i < width; i++) hidden[i] += net.embedding[start + i];
  }
  let result = balance * net.material + net.offset;
  for (let i = 0; i < width; i++) {
    hidden[i] = Math.tanh(hidden[i]);
    result += hidden[i] * net.head[i];
  }
  return result;
}

export function validValue(net) {
  const vector = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  return Number.isFinite(net?.material) && Number.isFinite(net.offset) &&
    vector(net.bias, width) && vector(net.head, width) && vector(net.embedding, inputs * width);
}
