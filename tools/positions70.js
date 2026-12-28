// Stream sparse features to the offline trainer without a second dataset on disk.
import { readFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { FastBoard } from "../src/fastBoard.js";
import { encodeValue } from "../src/value56.js";

const archive = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
const rows = Array.from({ length: 8 }, (_, i) =>
  archive["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse)
).flat().sort((a, b) => a.id - b.id);
if (rows.length !== 40000) throw Error("Incomplete teacher archive");
const key = fen => fen.split(" ").slice(0, 4).join(" ");
const seen = new Set();
function emit({ fen, cp }, split) {
  if (!Number.isFinite(cp) || seen.has(key(fen))) return;
  const board = new FastBoard(fen);
  const { active, balance } = encodeValue(board);
  const pieces = active.filter(x => x < 768).sort((a,b) => a-b);
  const rights = [768,769,770,771].map(x => Number(active.includes(x)));
  const context = [balance, ...rights, Number(active.includes(772)), board._moves().length / 40];
  // Keep symmetric examples together. File reversal is valid only without castling rights.
  const variants = [pieces];
  if (!rights.some(Boolean)) variants.push(pieces.map(x => x ^ 7).sort((a,b) => a-b));
  const keys = variants.map(v => v.join(",") + "|" + context.slice(1,5).join(""));
  if (keys.some(k => seen.has(k))) return;
  seen.add(key(fen));
  keys.forEach(k => seen.add(k));
  for (const v of split === "train" ? variants : [pieces])
    console.log(JSON.stringify([split, v, context, cp]));
}
for (const row of rows.slice(-4000)) emit(row, "test");
for (const row of rows.slice(34000,36000)) emit(row, "validation");
for (const row of rows.slice(0,34000)) emit(row, "train");
