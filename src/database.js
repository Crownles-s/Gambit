import { Chess } from "chess.js";
import { Decompress } from "fzstd";

// Keep only the main line of the current game. Comments and nested variations
// can span chunks. Results, fresh headers and standalone move lists delimit games.
export function pgnReader(accept, skip) {
  let moves = [],
    tags = {},
    token = "",
    header = "",
    invalid = false;
  let brace = false,
    comment = false,
    variation = 0,
    quoted = false,
    escaped = false;
  let start = true,
    blank = true,
    cr = false,
    nag = false;
  function end(result) {
    if (moves.length || invalid) {
      if (
        invalid ||
        (tags.variant && !/^(standard|normal|chess)$/i.test(tags.variant))
      )
        skip();
      else accept(moves, result || tags.result, tags.fen);
    }
    moves = [];
    tags = {};
    invalid = false;
    variation = 0;
  }
  function flush() {
    const san = token.replace(/^\d+\.+|^\.+/, "").replace(/[!?]+$/, "");
    token = "";
    if (!san || /^e\.p\.$/i.test(san)) return;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) return end(san);
    if (moves.length >= 16384) invalid = true;
    if (!invalid) moves.push(san);
  }
  return (text, last = false) => {
    for (const c of text) {
      if (cr && c === "\n") {
        cr = false;
        continue;
      }
      cr = c === "\r";
      if (nag && /\d/.test(c)) continue;
      nag = false;
      const newline = c === "\n" || c === "\r";
      if (comment) {
        if (newline) {
          comment = false;
          start = true;
        }
        continue;
      }
      if (brace) {
        if (c === "}") brace = false;
        continue;
      }
      if (header) {
        if (newline) {
          header = "";
          invalid = true;
          start = true;
          continue;
        }
        if (c === "]" && !quoted) {
          const match = /^\[\s*(FEN|Result|Variant)\s+"([^"]*)"/i.exec(header);
          if (match) tags[match[1].toLowerCase()] = match[2];
          header = "";
        } else {
          if (!escaped && c === '"') quoted = !quoted;
          escaped = !escaped && c === "\\";
          if (header.length < 2048) header += c;
        }
        continue;
      }
      if (c === "[" && !variation) {
        flush();
        if (moves.length || invalid) end();
        header = "[";
        quoted = escaped = false;
        blank = false;
        continue;
      }
      if (c === "{" || c === ";" || (start && c === "%")) {
        if (!variation) flush();
        brace = c === "{";
        comment = !brace;
        blank = false;
        continue;
      }
      if (c === "(") {
        if (!variation) flush();
        variation++;
        continue;
      }
      if (c === ")") {
        if (variation) variation--;
        else invalid = true;
        continue;
      }
      if (variation) continue;
      if (/\s/.test(c)) {
        flush();
        if (newline) {
          if (blank && moves.length) end();
          blank = start = true;
        }
        continue;
      }
      blank = start = false;
      if (c === "$") {
        flush();
        nag = true;
        continue;
      }
      if (token.length < 64) token += c;
      else invalid = true;
    }
    if (last) {
      if (header || brace || variation) invalid = true;
      flush();
      end();
    }
  };
}

// Update only after the complete main line has passed a legal replay.
export function studyGame(
  policy,
  moves,
  result,
  fen,
  random = Math.random,
  score,
) {
  const sample = sampleGame(moves, result, fen, random);
  if (!sample) return false;
  return learnSample(policy, sample.before, sample.lan, score);
}

export function sampleGame(moves, result, fen, random = Math.random) {
  const game = new Chess(fen);
  const winner = result === "1-0" ? "w" : result === "0-1" ? "b" : null;
  let sample,
    count = 0;
  for (const san of moves) {
    const m = game.move(san);
    if ((!winner || m.color === winner) && random() < 1 / ++count) sample = m;
  }
  return sample;
}

export function learnSample(policy, fen, teacher, score) {
  const pos = new Chess(fen);
  const legal = pos.moves({ verbose: true });
  const target = legal.findIndex((m) => m.lan === teacher);
  if (target < 0) return false;
  const logits = policy(pos, legal, teacher);
  score?.(logits, target);
  return true;
}

export async function streamGames(file, accept, skip, progress) {
  const feed = pgnReader(accept, skip);
  const decoder = new TextDecoder();
  const decode = (chunk) => feed(decoder.decode(chunk, { stream: true }));
  const zst = /\.zst$/i.test(file.name);
  const gzip = /\.gz$/i.test(file.name);
  if (!/\.(pgn|txt|zst|gz)$/i.test(file.name))
    throw Error("Choose PGN, TXT, PGN.GZ or PGN.ZST.");
  const unpack = zst ? new Decompress(decode) : null;
  let bytes = 0;
  let stream = file.stream().pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.length;
        controller.enqueue(chunk);
      },
    }),
  );
  if (gzip) stream = stream.pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const stride = unpack ? 2048 : 8192;
      for (let i = 0; i < value.length; i += stride) {
        const chunk = value.subarray(i, i + stride);
        if (unpack) unpack.push(chunk);
        else decode(chunk);
        await progress(gzip ? bytes : bytes - value.length + i + chunk.length);
      }
    }
    if (unpack) unpack.push(new Uint8Array(), true);
    feed(decoder.decode(), true);
    await progress(file.size);
  } finally {
    await reader.cancel().catch(() => {});
  }
}
