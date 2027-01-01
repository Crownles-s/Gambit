// Fit two gates on a subset of the training split, one per NNUE generation.
import { readFileSync, writeFileSync } from "node:fs";
import old from "../tests/fixtures/value70.json" with {type:"json"};
import large from "../models/value77.json" with {type:"json"};
import { Accumulator } from "../src/neural60.js";
import { auxiliary } from "../src/auxiliary70.js";
import { FastBoard } from "../src/fastBoard.js";
import { positionScore } from "../src/hybrid.js";

const inputs = JSON.parse(readFileSync("data/j795/fusion.json"));
const rows = [];
for (const [fen,cp] of inputs) {
  const board = new FastBoard(fen+" 0 1");
  if (board.inCheck()) continue;
  const classic = positionScore(board,true,true);
  const second = auxiliary(board)*0.38;
  const mobility = board._moves({ legal:false }).length;
  for (const model of [old,large]) {
    const neural = new Accumulator(board,model).evaluate(board,mobility)*400;
    const local = classic + Math.max(-110,Math.min(110,(neural-classic)*.42));
    rows.push(local,second,neural,cp);
  }
}
console.log(rows.length/8,"fusion rows");
writeFileSync("data/j795/gates.f32",Buffer.from(Float32Array.from(rows).buffer));
