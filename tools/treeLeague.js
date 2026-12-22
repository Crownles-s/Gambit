// Eight deterministic training branches. Average only after all eight finish.
import {
  readFileSync,
  writeFileSync,
  openSync,
  closeSync,
  writeSync,
} from "node:fs";
import { FastBoard } from "./treeFast.js";
import { validNet, treeSearch, update } from "../src/tree.js";
import { loadPolicy } from "../src/policy.js";
const [dir, branch] = process.argv.slice(2),
  count = 128;
const read = (file) => JSON.parse(readFileSync(dir + "/" + file));
const save = (file, data) =>
  writeFileSync(dir + "/" + file, JSON.stringify(data) + "\n");
const net = read("supervised.json");
if (!validNet(net)) throw Error("Invalid model");
if (branch === "merge") {
  const branches = Array.from({ length: 8 }, (_, i) =>
    read("branch-" + i + ".json"),
  );
  if (!branches.every((m) => validNet(m) && m.games === net.games + count))
    throw Error("Incomplete branches");
  function avg(rows) {
    return Array.isArray(rows[0])
      ? rows[0].map((_, i) => avg(rows.map((row) => row[i])))
      : rows.reduce((n, x) => n + x, 0) / rows.length;
  }
  for (const key of ["policy", "trunk", "value"])
    net[key] = avg(branches.map((m) => m[key]));
  net.games += count * branches.length;
  if (!validNet(net)) throw Error("Invalid weights");
  save("after.json", net);
} else {
  const j = Number(branch);
  if (!Number.isInteger(j) || j < 0 || j >= 8)
    throw Error("Branch must be 0 to 7");
  const corpus = readFileSync(dir + "/corpus.jsonl", "utf8")
    .trim()
    .split("\n");
  const buf = readFileSync("public/policy.bin");
  const policy = loadPolicy(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  );
  const filename = "branch-" + branch + ".json";
  const log = openSync(dir + "/trace-" + branch + ".jsonl", "wx");
  let seed = 7737 + j;
  const rng = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let g = 0; g < count; g++) {
    const game = ((j + g * 8) * 7919) % 30000;
    const opening = JSON.parse(corpus[game])[0].split(" ").slice(0, 12);
    const b = new FastBoard();
    for (const uci of opening) b.move(uci);
    const trace = [],
      moves = [];
    while (!b.isGameOver() && trace.length < 160) {
      const { move, example } = treeSearch(b, net, {
        simulations: 12,
        explore: trace.length < 24,
        rng,
        policy,
      });
      trace.push({ ...example, side: b.turn() });
      b.move(move);
      moves.push(move);
    }
    const winner = b.isCheckmate() ? (b.turn() === "w" ? "b" : "w") : null;
    const draw = b.isDraw();
    for (const row of trace.reverse()) {
      row.reward = winner ? (row.side === winner ? 1 : -1) : draw ? 0 : null;
      update(net, row, 0.00065 * (1 - (0.7 * g) / count));
    }
    net.games++;
    writeSync(
      log,
      JSON.stringify({
        opening,
        moves,
        outcome: winner || (draw ? "draw" : "capped"),
      }) + "\n",
    );
    if (g % 8 === 7 || g === count - 1) save(filename, net);
  }
  closeSync(log);
}
