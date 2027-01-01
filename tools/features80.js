// Use the deployed fixed-point embedding and static evaluation, not a proxy.
import { readFileSync, writeFileSync } from "node:fs";
import { Accumulator } from "../src/neural60.js";
import { FastBoard } from "../src/fastBoard.js";
import { positionScore } from "../src/hybrid.js";
import { auxiliary } from "../src/auxiliary70.js";
import { phaseAdjustment } from "../src/evaluation78.js";
import { endingBonus, materialCount } from "../src/endgame799.js";
import { fusionFeatures, valid80 } from "../src/hybrid80.js";
import { vectorUpdates } from "../src/simd79.js";
import { fastOutput } from "../src/speed7910.js";
import model from "../models/hybrid80.json" with {type:"json"};

if(!valid80(model))throw Error("Invalid 8.0 model");
const meta=JSON.parse(readFileSync("data/j80/manifest.json"));
if(meta.sha256!==model.dataset)throw Error("Dataset mismatch");
const rows=JSON.parse(readFileSync("data/j80/sample.json"));
const floats=new Float32Array(rows.length*17);
for(const [i,[fen,cp,index]] of rows.entries()){
  const b=new FastBoard(fen+" 0 1"), pieces=materialCount(b);
  const base=positionScore(b,true,true)+(pieces<=10?endingBonus(b):0)+phaseAdjustment(b);
  const state=new Accumulator(b,model,vectorUpdates(model.embedding));
  state.output=fastOutput(model);
  const neural=state.evaluate(b,0)*400;
  const second=auxiliary(b)*.38;
  const x=fusionFeatures(base,neural,second,pieces,b.inCheck(),b._castling.w||b._castling.b);
  if(index%1010<1000 || index%1010===1005 || index%1010===1006)throw Error("Not a fusion or test row");
  floats.set([index%1010<1005?1:3,cp,base,neural,second,...x],i*17);
}
if(!floats.every(Number.isFinite))throw Error("Invalid input features");
writeFileSync("data/j80/gates.f32",Buffer.from(floats.buffer));
console.log(rows.length,"fusion and test records");
