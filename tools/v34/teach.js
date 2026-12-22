import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, openSync, writeSync, closeSync } from "node:fs";
const [source, run, i] = process.argv.slice(2);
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
const out = openSync(run + "/teacher-" + i + ".jsonl", "wx");
try {
  await command("uci", "uciok");
  await command("setoption name Hash value 16\nisready", "readyok");
  const rows = readFileSync(source + "/points-" + i + ".jsonl", "utf8")
    .trim()
    .split("\n");
  for (let j = 0; j < 5000; j++) {
    const decisions = JSON.parse(rows[j]);
    const [id, fen, human, reward] = decisions[j % decisions.length];
    const [move, cp, depth] = await command(
      "position fen " + fen + "\ngo nodes 1536",
      "bestmove",
    );
    if (!move || !Number.isFinite(cp)) throw Error(fen);
    writeSync(
      out,
      JSON.stringify({ id, fen, human, reward, move, cp, depth }) + "\n",
    );
  }
} finally {
  engine.kill();
  closeSync(out);
}
