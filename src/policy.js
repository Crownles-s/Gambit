// Both checkpoint formats use channel-first convolutions and score legal moves only.
const names = "pnbrqk";
function squareIndex(square) {
  return (Number(square[1]) - 1) * 8 + "abcdefgh".indexOf(square[0]);
}
export function moveIndex(move) {
  const slot = move.promotion ? " nbrq".indexOf(move.promotion) : 0;
  return (squareIndex(move.from) * 64 + squareIndex(move.to)) * 5 + slot;
}

export function encode(game) {
  const input = new Float32Array(18 * 64);
  game
    .board()
    .flat()
    .forEach((piece, i) => {
      if (!piece) return;
      const channel = names.indexOf(piece.type) + (piece.color === "b" ? 6 : 0);
      input[channel * 64 + i] = 1;
    });
  const [, turn, rights, ep] = game
    .fen({ forceEnpassantSquare: true })
    .split(" ");
  const flags = [
    turn === "w",
    ...Array.from("KQkq", (c) => rights.includes(c)),
  ];
  flags.forEach((flag, i) => {
    if (flag) input.fill(1, (12 + i) * 64, (13 + i) * 64);
  });
  // chess.js drops a double-step target if no enemy pawn is adjacent.
  // The training encoder records every double step, even if no capture exists.
  // FastBoard can read the last double push without replaying the entire game.
  if (game.doublePushFile) {
    const file = game.doublePushFile();
    const target = file ? file + (turn === "b" ? "3" : "6") : ep;
    if (target !== "-") input[17 * 64 + (squareIndex(target) ^ 56)] = 1;
    return input;
  }
  const last = game.history({ verbose: true }).at(-1);
  const target = last?.isBigPawn()
    ? last.from[0] + (last.color === "w" ? "3" : "6")
    : ep;
  if (target !== "-") input[17 * 64 + (squareIndex(target) ^ 56)] = 1;
  return input;
}

function oriented(game, spatial) {
  const raw = encode(game);
  if (!spatial || game.turn() === "w") return raw;
  const board = new Float32Array(raw.length);
  const order = [6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 12, 15, 16, 13, 14, 17];
  order.forEach((src, c) => {
    for (let i = 0; i < 64; i++)
      board[c * 64 + i] = c === 12 ? 1 : raw[src * 64 + (i ^ 56)];
  });
  return board;
}

function convolution(input, layer) {
  const { weights, bias } = layer;
  const result = new Float32Array(16 * 64);
  for (let f = 0; f < 16; f++) {
    for (let pos = 0; pos < 64; pos++) {
      const x = pos % 8,
        y = pos >> 3;
      let sum = bias[f];
      for (let channel = 0; channel < input.length / 64; channel++) {
        const base = ((f * input.length) / 64 + channel) * 9;
        for (let dy = -1; dy <= 1; dy++) {
          if (y + dy < 0 || y + dy > 7) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (x + dx < 0 || x + dx > 7) continue;
            sum +=
              input[channel * 64 + pos + dy * 8 + dx] *
              weights[base + 4 + dy * 3 + dx];
          }
        }
      }
      result[f * 64 + pos] = Math.max(sum, 0.1 * sum);
    }
  }
  return result;
}

function dense(input, layer, row) {
  let sum = layer.bias[row];
  const offset = row * input.length;
  for (let i = 0; i < input.length; i++)
    sum += input[i] * layer.weights[offset + i];
  return sum;
}

export function loadPolicy(buffer) {
  const format = new TextDecoder().decode(new Uint8Array(buffer, 0, 4));
  const spatial = format === "GSP2";
  if (!spatial && format !== "VGP1") throw Error("Unknown model version");
  let offset = 4;
  function read(count) {
    const data = new Float32Array(buffer, offset, count);
    offset += count * 4;
    return data;
  }
  function layer(rows, cols) {
    return { weights: read(rows * cols), bias: read(rows) };
  }
  const conv1 = layer(16, 18 * 9),
    conv2 = layer(16, 16 * 9);
  const conv3 = spatial ? layer(16, 16 * 9) : null;
  const hidden = layer(32, spatial ? 82 : 1024),
    head = layer(spatial ? 1 : 20480, 32);
  if (offset !== buffer.byteLength) throw Error("Invalid model size");
  // Fit a small, local residual on the frozen network's final features.
  // Only the rows of legal actions receive a softmax cross-entropy update.
  const residual = new Map();
  const policy = (game, moves, teacher) => {
    const input = oriented(game, spatial);
    let features = convolution(convolution(input, conv1), conv2);
    if (spatial) features = convolution(features, conv3);
    const mirror = game.turn() === "b" ? 56 : 0;
    const attacks = new Map();
    function flags(square) {
      if (!attacks.has(square)) {
        const enemies = game.attackers(square, game.turn() === "w" ? "b" : "w");
        attacks.set(square, [
          +!!enemies.length,
          +game.isAttacked(square, game.turn()),
          +enemies.some((s) => game.get(s)?.type === "p"),
        ]);
      }
      return attacks.get(square);
    }
    function candidate(move) {
      const a = squareIndex(move.from) ^ mirror,
        b = squareIndex(move.to) ^ mirror;
      const v = new Float32Array(82);
      let i = 0;
      for (const sq of [a ^ 56, b ^ 56]) {
        for (let j = 0; j < 18; j++) v[i++] = input[64 * j + sq];
        for (let j = 0; j < 16; j++) v[i++] = features[64 * j + sq];
      }
      v.set(flags(move.from), 68);
      v.set(flags(move.to), 71);
      if (move.promotion) v[74 + "nbrq".indexOf(move.promotion)] = 1;
      v[78] = Math.abs((a % 8) - (b % 8)) / 7;
      v[79] = ((b >> 3) - (a >> 3)) / 7;
      v[80] = (b >> 3) / 7;
      v[81] = (7 - Math.abs((b % 8) - 3.5) - Math.abs((b >> 3) - 3.5)) / 7;
      return v;
    }
    const embed = (x) =>
      Float32Array.from(hidden.bias, (_, i) => {
        const value = dense(x, hidden, i);
        return Math.max(value, 0.1 * value);
      });
    const global = spatial ? null : embed(features);
    const vectors = [];
    const ids = moves.map(moveIndex);
    const logits = ids.map((id, i) => {
      const h = global || embed(candidate(moves[i]));
      const norm = Math.max(1, Math.hypot(...h));
      const v = h.map((x) => x / norm);
      vectors.push(v);
      const delta = residual.get(id);
      let adjustment = 0;
      if (delta) for (let j = 0; j < 32; j++) adjustment += delta[j] * v[j];
      return (
        dense(h, head, spatial ? 0 : id) +
        Math.max(-0.75, Math.min(0.75, adjustment))
      );
    });
    if (teacher) {
      const target = moves.findIndex((m) => m.lan === teacher);
      if (target >= 0) {
        const max = Math.max(...logits);
        const prob = logits.map((x) => Math.exp(x - max));
        const sum = prob.reduce((a, b) => a + b, 0);
        ids.forEach((id, i) => {
          const row = residual.get(id) || new Float32Array(32);
          const step = 0.32 * (Number(i === target) - prob[i] / sum);
          for (let j = 0; j < 32; j++)
            row[j] = Math.max(-2, Math.min(2, row[j] + step * vectors[i][j]));
          residual.set(id, row);
        });
      }
    }
    return logits;
  };
  policy.snapshot = () =>
    Array.from(residual, ([id, row]) => [id, row.slice()]);
  policy.reset = (rows = []) => {
    residual.clear();
    for (const [id, row] of rows) residual.set(id, row.slice());
  };
  return policy;
}
