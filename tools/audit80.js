// Run once with the frozen models and the 20k rows after the training archive
// prefix. Compare the raw networks and the static scores used at search leaves.
import {readFileSync} from "node:fs";
import {FastBoard} from "../src/fastBoard.js";
import {Accumulator} from "../src/neural60.js";
import {vectorUpdates} from "../src/simd79.js";
import {fastOutput} from "../src/speed7910.js";
import {auxiliary} from "../src/auxiliary70.js";
import {positionScore} from "../src/hybrid.js";
import {phaseAdjustment,secondShare} from "../src/evaluation78.js";
import {materialCount,endingBonus} from "../src/endgame799.js";
import {fuse80} from "../src/hybrid80.js";
import previous from "../models/value77.json" with {type:"json"};
import model from "../models/hybrid80.json" with {type:"json"};
import gate from "../models/fusion80.json" with {type:"json"};

const clip=(v,limit)=>Math.max(-limit,Math.min(limit,v));
function scalar(b,net){
  const state=new Accumulator(b,net,vectorUpdates(net.embedding));
  state.output=fastOutput(net);
  return state.evaluate(b,0)*400;
}
const rows=JSON.parse(readFileSync("data/j80/audit.json"));
if(rows.length!==20000)throw Error("Expected 20,000 frozen audit rows");
const errors={};
for(const [i,[fen,target,index]] of rows.entries()){
  if(index!==10100000+i)throw Error("Overlapping positions");
  const b=new FastBoard(fen+" 0 1"), pieces=materialCount(b);
  const base=positionScore(b,true,true)+phaseAdjustment(b)+(pieces<=10?endingBonus(b):0);
  const small=scalar(b,previous), wide=scalar(b,model), second=auxiliary(b)*.38;
  const forecast=fuse80(gate,base,wide,second,pieces,b.inCheck(),b._castling.w||b._castling.b);
  const local=base+clip((small-base)*.42,110);
  const old=Math.round(b.inCheck()?local:local+clip((second-local)*secondShare(local,second,small,true),210));
  const anchor=base+clip((forecast-base)*.46,120);
  const current=Math.round(anchor+clip((second-anchor)*.61,200));
  for(const [name,score] of Object.entries({small,wide,forecast,old,current})){
    errors[name]=(errors[name]??0)+(Math.tanh(score/400)-Math.tanh(target/400))**2/rows.length;
  }
}
console.log("20,000-position mean squared errors",errors);
if(!Object.values(errors).every(Number.isFinite))throw Error("Nonfinite score");
