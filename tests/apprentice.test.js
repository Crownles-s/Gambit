import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from "node:fs";
import {Chess} from 'chess.js';
import {loadPolicy} from '../src/policy.js';
import {Lessons} from '../src/memory.js';
import {studyGame,improved,evaluate} from '../src/apprentice.js';
import champion from "./fixtures/treeWeights.json" with {type:"json"};
import fixtures from "../docs/v491/fixtures.json" with {type:"json"};
const b=new Chess(), rows=[];
for(const move of "e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O d6 c3 O-O Re1 a6".split(" ")){
 const fen=b.fen();
 rows.push({fen,target:b.move(move).lan});
}
function policy(){
 const buf=readFileSync("public/policy.bin");
 return loadPolicy(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
}
test("game training isolates policy and holds out every fifth unique sample",async()=>{
 const p=policy(), old=JSON.stringify(champion);
 const r=await studyGame([...rows,rows[0]],p,champion,()=>true);
 assert.equal(r.forge.start.n,14);
 assert.equal(r.tree.start.n,2);
 assert.equal(JSON.stringify(champion),old);
 assert.deepEqual(p.snapshot(),[]);
 assert.ok(r.forge.accepted&&r.weights.length);
 p.reset(r.weights);
 assert.ok(p.snapshot().length>0);
});
test("cancelled study discards partial weights",async()=>{
 const p=policy();let k=0;
 assert.equal(await studyGame(rows,p,null,()=>++k<5),null);
 assert.deepEqual(p.snapshot(),[]);
});
test("no promotion for worse predictions or fewer top moves",()=>{
 const a={n:5,hits:3,loss:1,prob:50};
 assert.ok(!improved(a,{...a,loss:.8,prob:60,hits:2}));
 assert.ok(!improved(a,a));
 assert.throws(()=>evaluate([3,4],-1));
});
test("only saved legal corrections are recalled",()=>{
 const m=new Lessons(),board=new Chess();
 assert.equal(m.correction(board),null);
 m.learn(board,{move:"e2e4",depth:10,nodes:16000,correction:true});
 assert.equal(m.correction(board),"e2e4");
 board.move('c4');assert.equal(m.correction(board),null);
});
test("all benchmark openings replay as Arena moves",()=>{
 for(const [,,pgn] of fixtures){
  const game=new Chess();
  for(const move of pgn.replace(/\d+\.\s*/g,"").trim().split(" "))game.move(move);
  assert.ok(!game.isGameOver());
 }
});
