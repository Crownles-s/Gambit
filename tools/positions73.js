// Input: a leading byte range of https://database.lichess.org/lichess_db_puzzle.csv.zst
// (CC0). The first move creates the puzzle, the second is the solution.
import { readFileSync } from "node:fs";
import { zstdDecompressSync, constants } from "node:zlib";
import { createHash } from "node:crypto";
import { FastBoard } from "../src/fastBoard.js";
import { encodeValue } from "../src/value56.js";

const files = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
const teacher = Array.from({length:8}, (_,i) =>
  files["teacher-" + i + ".jsonl"].trim().split("\n").map(JSON.parse)
).flat().sort((a,b) => a.id - b.id);
const seen = new Set();
const holdout=process.argv.includes("--holdout");
const candidates=[];
function add(game, move, split) {
  const active = encodeValue(game).active.filter(x => x < 768).sort((a,b) => a-b);
  const key = active.join(",");
  if (seen.has(key)) return;
  seen.add(key);
  seen.add(active.map(x => x ^ 7).sort((a,b) => a-b).join(","));
  if(holdout)return true;
  const legal = game._moves();
  const choice = legal.find(m => game.algebraicMove(m) === move);
  if (!choice) throw Error("Invalid policy label " + move);
  const sq = i => ((i >> 4) * 8 + (i & 7)) ^ (game.turn() === "w" ? 56 : 0);
  console.log(JSON.stringify([split, active, sq(choice.from), sq(choice.to)]));
}
for (const row of teacher.reverse())
  add(new FastBoard(row.fen), row.move, row.id >= 36000 ? "test" : row.id >= 34000 ? "validation" : "train");

const raw = readFileSync(process.argv[2]);
console.error("Puzzle sample SHA256", createHash("sha256").update(raw).digest("hex"));
const lines = zstdDecompressSync(raw, {
  finishFlush:constants.ZSTD_e_flush, maxOutputLength:128*1024*1024,
}).toString().split("\n");
for (const line of lines.slice(1,-1)) {
  const [,fen,lineMoves,,,popularity] = line.split(",");
  if (+popularity < 70) {
    if(holdout && +popularity>=50 && candidates.length<128)candidates.push(line);
    continue;
  }
  const [setup,solution] = lineMoves.split(" ");
  const game = new FastBoard(fen);
  const raw = game._moves().find(m => game.algebraicMove(m) === setup);
  if (!raw) throw Error("Invalid puzzle setup");
  game.move({raw});
  add(game,solution,"tactics");
}
if(holdout){
  const policy=JSON.parse(readFileSync("models/policy73.json"));
  if(createHash("sha256").update(raw).digest("hex")!==policy.sha256)
    throw Error("Expected the original CC0 Lichess training archive");
  // Process excluded puzzles last, after indexing all training rows and mirrors.
  const selected=[];
  for(const line of candidates){
    const [id,fen,moves,rating]=line.split(",");
    const [setup,solution]=moves.split(" ");
    const game=new FastBoard(fen);
    game.move(setup);
    if(add(game,solution,"holdout")){
      if(!game.moves({verbose:true}).some(m=>m.lan===solution))throw Error(id);
      selected.push([id,game.fen(),solution,+rating]);
    }
    if(selected.length===24)break;
  }
  if(selected.length!==24)throw Error("Insufficient distinct puzzles");
  console.log(JSON.stringify(selected,null,2));
}
