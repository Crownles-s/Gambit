// node tools/compare799.js [opening pairs] [milliseconds per move]
// Each worker owns one pair. No resignation, scoring by material or network calls.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { readFileSync } from "node:fs";
import { FastBoard } from "../src/fastBoard.js";
import { treeSearch, validNet } from "../src/tree.js";
import { loadPolicy } from "../src/policy.js";
import { endingMove, probe } from "../src/endings.js";
import { estimate } from "../src/benchmark.js";
import { category } from "../src/learning74.js";
import base from "../models/mcts-v5.0.json" with {type:"json"};
import fixtures from "../docs/mcts/fixtures.json" with {type:"json"};
import checks from "../models/check74.json" with {type:"json"};

const incumbent={...base,search53:true,search56:true,search57:true,search592:true,
  hybrid60:true,hybrid65:true,dual70:true,reuse71:true,cnn72:true,tactics73:true,
  learn74:true,search75:true,fusion76:true,large77:true,phase78:true,parallel79:true,search795:true};
const nets=[incumbent,{...incumbent,search799:true}];
if (!nets.every(validNet)) throw Error("Invalid network");
const ms=Number(process.argv[3]??50), pairs=Number(process.argv[2]??6);
if(!Number.isInteger(ms)||ms<10||!Number.isInteger(pairs)||pairs<1||pairs>fixtures.length)
  throw Error("Expected a positive fixture count and at least 10 ms per move");
const simulations=Math.max(16,Math.min(2048,Math.floor(ms*0.65)));
const bytes=readFileSync("public/policy.bin");
const policy=loadPolicy(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const search=(b,i)=>treeSearch(b,nets[i],{policy,ms,simulations});
function warmup(){
  for(const i of [0,1,1,0])search(new FastBoard(),i);
}

// Keep conversion separate from move agreement. Disable the app's immediate
// lookup for the attacking engine and use an exact defender.
function conversion(i) {
  const cases=[
    "7k/8/4K3/4P3/8/8/8/8 w - - 0 1",
    "7k/8/5K2/8/8/8/8/R7 w - - 0 1",
    "4k3/8/2KP4/8/8/8/8/8 w - - 0 1",
    "7k/8/8/8/3K4/8/8/1Q6 w - - 0 1",
  ];
  let wins=0;
  for(const fen of cases){
    const b=new FastBoard(fen);
    if(probe(b)?.winner!=="w")throw Error("Expected winning fixture");
    for(let ply=0;ply<32 && !b.isGameOver();ply++){
      if(probe(b)?.winner!=="w") break;
      b.move((b.turn()==="w"?search(b,i):endingMove(b)).move);
    }
    if(b.isCheckmate() && b.turn()==="b")wins++;
  }
  return [wins,cases.length];
}

if(!isMainThread){
  warmup();
  const [eco,name,line]=fixtures[Math.floor(workerData*fixtures.length/pairs)];
  const games=[], stats=nets.map(()=>({moves:0,depth:0,nodes:0,time:0}));
  for(const color of workerData%2 ? ["b","w"] : ["w","b"]){
    const b=new FastBoard();
    b.loadPgn(line);
    let plies=0;
    while(!b.isGameOver() && plies<320){
      const i=Number(b.turn()===color), row=stats[i];
      let result=endingMove(b);
      if(!result){
        const start=performance.now();
        result=search(b,i);
        row.time+=performance.now()-start;
        row.moves++;
        row.depth+=result.depth??0;
        row.nodes+=result.tacticalNodes??0;
      }
      b.move(result.move);
      plies++;
    }
    if(!b.isGameOver()) throw Error("Unfinished game in "+eco+"; no promotion decision");
    games.push({color,plies,score:b.isCheckmate()?Number(b.turn()!==color):0.5});
  }
  parentPort.postMessage({eco,name,games,stats});
} else {
  // Teacher agreement is diagnostic only. Do not use these labels during a game.
  warmup();
  for(const i of [0,1]){
    const rows={tactical:[0,0],positional:[0,0],ending:[0,0]};
    for(const [fen,target] of checks){
      const b=new FastBoard(fen);
      const m=b.moves({verbose:true}).find(m=>m.lan===target);
      const key=category(b,m,fen);
      const row=rows[key];
      if(row[1]>=8)continue;
      row[1]++;
      row[0]+=Number(search(b,i).move===target);
      if(Object.values(rows).every(a=>a[1]===8))break;
    }
    console.log(i?"7.9.9":"7.9.5","teacher matches / positions",rows,"converted within 32 plies",conversion(i));
  }
  if(process.argv.includes("--positions-only")) process.exitCode=0;
  else await match();
}

async function match(){
  let next=0;
  const results=[];
  async function run(){
    while(next<pairs){
      const index=next++;
      const pair=await new Promise((resolve,reject)=>{
        const worker=new Worker(new URL(import.meta.url),{workerData:index,argv:[String(pairs),String(ms)]});
        worker.once("message",resolve);
        worker.once("error",reject);
        worker.once("exit",code=>reject(Error("Worker ended without results: "+code)));
      });
      results[index]=pair;
      console.log(pair.eco,pair.name,pair.games);
    }
  }
  await Promise.all(Array.from({length:Math.min(3,availableParallelism(),pairs)},run));
  for(const i of [0,1]){
    const sum=key=>results.reduce((n,r)=>n+r.stats[i][key],0);
    console.log(i?"7.9.9":"7.9.5",{meanDepth:sum("depth")/sum("moves"),
      tacticalNodesPerSearchSecond:Math.round(sum("nodes")*1000/sum("time")),
      meanMs:sum("time")/sum("moves")});
  }
  const scores=results.flatMap(r=>r.games.map(g=>g.score));
  const count=x=>scores.filter(s=>s===x).length;
  // Center the existing paired rating estimate on an arbitrary reference
  // and subtract it, so only relative strength is reported.
  const est=estimate(results.map(r=>(r.games[0].score+r.games[1].score)/2),2000);
  const delta=x=>x==null?null:x-2000;
  console.log({pairs,ms,simulations,wins:count(1),draws:count(0.5),losses:count(0),
    score:est.score,relativeElo:delta(est.elo),interval95:[delta(est.low)??"-inf",delta(est.high)??"+inf"],
    ahead:est.score>0.5});
}
