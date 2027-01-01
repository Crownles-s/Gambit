// node tools/validate7910.js [pairs=1] [ms=40] [Stockfish UCI_Elo=1600]
// Set pairs to zero to run only the held-out Lichess CC0 puzzle check.
// Regenerate the fixture with tools/positions73.js <original archive> --holdout.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { FastBoard } from "../src/fastBoard.js";
import { treeSearch } from "../src/tree.js";
import { loadPolicy } from "../src/policy.js";
import { endingMove } from "../src/endings.js";
import { estimate } from "../src/benchmark.js";
import { latest as champion, previous as predecessor, hybrid80, preferences } from "./versions7910.js";
const v80=process.argv.includes("--v80");
const [previous,latest]=v80?[champion,hybrid80]:[predecessor,champion];
import puzzles from "../tests/lichess7910.json" with {type:"json"};
import fixtures from "../docs/mcts/fixtures.json" with {type:"json"};

const pairs=Number(process.argv[2]??1), ms=Number(process.argv[3]??40), rating=Number(process.argv[4]??1600);
if(![pairs,ms,rating].every(Number.isInteger) || pairs<0 || pairs>fixtures.length ||
   ms<10 || rating<1320 || rating>3190)throw Error("Invalid pairs, milliseconds or UCI_Elo");
const bytes=readFileSync("public/policy.bin");
const policy=loadPolicy(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
function search(b,net,time,book=false){
  return treeSearch(b,net,{ms:time,simulations:Math.max(16,Math.min(2048,Math.floor(time*0.65))),
    policy,preferences:book?preferences(b):undefined}).move;
}
for(const net of [latest,previous,previous,latest])search(new FastBoard(),net,ms);
for(const time of [ms,ms*2]){
  const hits=[0,0];
  for(const [index,[,fen,target]] of puzzles.entries()){
    for(const i of index%2?[1,0]:[0,1])
      hits[i]+=Number(search(new FastBoard(fen),i?latest:previous,time)===target);
  }
  console.log("First moves matched",{time,total:puzzles.length,[v80?"7.9.10":"7.9.9"]:hits[0],[v80?"8.0":"7.9.10"]:hits[1]});
}

if(pairs)await match();
async function match(){
  const fish=spawn(process.execPath,["node_modules/stockfish/bin/stockfish-19-lite-single.js"],
    {stdio:["pipe","pipe","inherit"],windowsHide:true});
  const lines=createInterface({input:fish.stdout})[Symbol.asyncIterator]();
  const send=cmd=>fish.stdin.write(cmd+"\n");
  async function until(prefix){
    const timer=setTimeout(()=>fish.kill(),Math.max(15000,ms*3));
    try{
      while(true){
        const {value,done}=await lines.next();
        if(done)throw Error("Stockfish stopped before "+prefix);
        if(value.startsWith(prefix))return value;
      }
    }finally{clearTimeout(timer);}
  }
  const scores=[];
  try{
    send("uci");await until("uciok");
    send("setoption name Hash value 16");
    send("setoption name UCI_LimitStrength value true");
    send("setoption name UCI_Elo value "+rating);
    for(let i=0;i<pairs;i++){
      const [eco,name,pgn]=fixtures[Math.floor((i+0.33)*fixtures.length/pairs)];
      const pair=[];
      for(const color of ["w","b"]){
        const b=new FastBoard();
        b.loadPgn(pgn);
        const line=b.history({verbose:true}).map(m=>m.lan);
        send("ucinewgame");send("isready");await until("readyok");
        for(let ply=0;ply<320 && !b.isGameOver();ply++){
          let move=endingMove(b)?.move;
          if(!move && b.turn()===color)move=search(b,latest,ms,true);
          if(!move){
            send("position startpos moves "+line.join(" "));
            send("go movetime "+ms);
            move=(await until("bestmove ")).split(" ")[1];
          }
          b.move(move);
          line.push(move);
        }
        if(!b.isGameOver())throw Error("Incomplete pair; no rating estimate");
        pair.push(b.isCheckmate()?Number(b.turn()!==color):0.5);
      }
      console.log(eco,name,"Jonathan as white, black",pair);
      scores.push((pair[0]+pair[1])/2);
    }
    const result=estimate(scores,rating);
    console.log({rating,ms,pairs,score:result.score});
    if(result.low!==null && result.high!==null)console.log("Approximate UCI-relative estimate",result);
    else console.log("Too few decisive pairs for a bounded 95% rating interval.");
  }finally{fish.kill();}
}
