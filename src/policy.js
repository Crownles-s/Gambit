// The browser runs the same channel-first convolutions as PolicyNet. Only the
// candidate rows of the large output matrix need a dot product at play time.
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
  const last = game.history({ verbose: true }).at(-1);
  const target = last?.isBigPawn()
    ? last.from[0] + (last.color === "w" ? "3" : "6")
    : ep;
  if (target !== "-") input[17 * 64 + (squareIndex(target) ^ 56)] = 1;
  return input;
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
  if (new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== "VGP1")
    throw Error("Unknown model version");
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
  const hidden = layer(32, 1024),
    head = layer(20480, 32);
  if (offset !== buffer.byteLength) throw Error("Invalid model size");
  return (game, moves) => {
    const features = convolution(convolution(encode(game), conv1), conv2);
    const embedding = Float32Array.from(hidden.bias, (_, i) => {
      const value = dense(features, hidden, i);
      return Math.max(value, 0.1 * value);
    });
    return moves.map((move) => dense(embedding, head, moveIndex(move)));
  };
}
