import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import {
  createReadStream,
  existsSync,
  appendFileSync,
  readFileSync,
} from "node:fs";
import { Chess } from "chess.js";
const [
  source = "docs/selfplay.jsonl",
  out = "docs/v45/extra.jsonl",
  limit = "1536",
] = process.argv.slice(2);
const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
const seen = new Set(
  existsSync(out)
    ? readFileSync(out, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => key(JSON.parse(l).fen))
    : [],
);
const engine = spawn(
  process.execPath,
  ["node_modules/stockfish/bin/stockfish-19-lite-single.js"],
  { stdio: ["pipe", "pipe", "inherit"] },
);
const lines = createInterface({ input: engine.stdout })[Symbol.asyncIterator]();
async function command(cmd, until) {
  engine.stdin.write(cmd + "\n");
  let cp, depth;
  while (true) {
    const { done, value } = await lines.next();
    if (done) throw Error("Engine stopped");
    const score = value.match(/score (cp|mate) (-?\d+)/);
    if (score) {
      cp = score[1] === "cp" ? +score[2] : Math.sign(+score[2]) * 30000;
      depth = +value.match(/depth (\d+)/)[1];
    }
    if (value.startsWith(until)) return [value.split(" ")[1], cp, depth];
  }
}
try {
  await command("uci", "uciok");
  await command("setoption name Hash value 16\nisready", "readyok");
  traces: for await (const line of createInterface({
    input: createReadStream(source),
  })) {
    if (!line.trim()) continue;
    const row = JSON.parse(line),
      b = new Chess(row.start);
    for (const m of row.moves) {
      b.move(m);
      const fen = b.fen();
      if (seen.size >= Number(limit)) break traces;
      if (b.isGameOver() || seen.has(key(fen))) continue;
      const [move, cp, depth] = await command(
        "position fen " + fen + "\ngo nodes 2048",
        "bestmove",
      );
      if (
        !Number.isFinite(cp) ||
        !b.moves({ verbose: true }).some((x) => x.lan === move)
      )
        throw Error(fen);
      appendFileSync(out, JSON.stringify({ fen, move, cp, depth }) + "\n");
      seen.add(key(fen));
    }
  }
  console.log(seen.size, "labels");
} finally {
  engine.kill();
}
